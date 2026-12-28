// Full body animation for every player and bot, worked out live each frame:
//  - feet are planted and move by distance walked, so they do not slide
//  - both hands stay on the marker (two bone IK) while walking, aiming, reloading
//  - standing, running, strafing, crouching, crawling, sliding, jumping and "out"
import * as THREE from 'three';

const V = THREE.Vector3, Q = THREE.Quaternion;
const X = new V(1, 0, 0), Y = new V(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

// Where the hands go, measured on models/marker.glb inside the marker group.
export const GRIP = {
  right: new V(0.02, 0.02, 0.005), left: new V(0.02, 0.03, -0.142),
  rightWrist: new V(0.035, -0.012, 0.085), leftWrist: new V(-0.012, -0.018, -0.075),
  hopper: new V(-0.054, 0.2, -0.105)
};

const a1 = new V(), a2 = new V(), a3 = new V(), a4 = new V(), a5 = new V(), a6 = new V(), q1 = new Q(), q2 = new Q(), e1 = new THREE.Euler();

export function prepareRig(rig) {
  // rest pose in model space
  const P = {}, len = {};
  rig.model.updateMatrixWorld(true);
  const inv = new THREE.Matrix4();
  if (rig.model.parent) { inv.copy(rig.model.parent.matrixWorld).invert(); }
  rig.order.forEach((n) => { P[n] = new V().setFromMatrixPosition(rig.bones[n].matrixWorld).applyMatrix4(inv); });
  [['thigh', 'shin', 'foot'], ['upperarm', 'forearm', 'hand']].forEach(([a, b, c]) => ['l', 'r'].forEach((s) => {
    len[a + s] = P[a + '_' + s].distanceTo(P[b + '_' + s]); len[b + s] = P[b + '_' + s].distanceTo(P[c + '_' + s]);
  }));
  rig.rest = P; rig.len = len; rig.D = {}; rig.at = {};
  rig.order.forEach((n) => { rig.D[n] = new Q(); rig.at[n] = P[n].clone(); });
  rig.a = { phase: Math.random(), run: 0, crouch: 0, prone: 0, aim: 0, dead: 0, air: 0, slide: 0, reload: 0, kick: 0, pitch: 0, vx: 0, vz: 0, last: null, t: Math.random() * 9, turn: 0, lastYaw: null, step: 0, out: -1 };
  rig.hit = { dir: new V(0, 0, 1), axis: new V(1, 0, 0), side: 1, gun: new V(), gunV: new V(), gunQ: new Q(), spin: new V(), loose: false };
  rig.markerPos = new V(0.1, 1.05, -0.2); rig.markerQ = new Q();
  return rig;
}

// Turn the limb a->b->c so its end reaches `target`, bending toward `pole`.
function limb(rig, up, low, end, target, pole, side) {
  const { rest, at, D, len } = rig; const A = at[up + side], la = len[up + side[1]], lb = len[low + side[1]];
  const d = a1.subVectors(target, A); let dist = d.length(); const max = (la + lb) * 0.998;
  if (dist > max) dist = max; if (dist < Math.abs(la - lb) + 0.02) dist = Math.abs(la - lb) + 0.02;
  d.normalize();
  const cosA = clamp((la * la + dist * dist - lb * lb) / (2 * la * dist), -1, 1);
  const p = a2.copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, -1); p.normalize();
  const mid = a3.copy(A).addScaledVector(d, la * cosA).addScaledVector(p, la * Math.sqrt(1 - cosA * cosA));
  const tip = a4.copy(A).addScaledVector(d, dist);
  aim(D[up + side], rest[low + side], rest[up + side], mid, A, p);
  aim(D[low + side], rest[end + side], rest[low + side], tip, mid, p);
  at[low + side].copy(mid); at[end + side].copy(tip);
}
// Rotation taking the rest direction (to - from) onto (to2 - from2).
function aim(out, restTo, restFrom, to, from) {
  a5.subVectors(restTo, restFrom).normalize(); a6.subVectors(to, from).normalize(); out.setFromUnitVectors(a5, a6);
}

// Stand a fighter back up at once (new round, or the replay winding back).
export function revive(rig) { const A = rig.a; A.out = -1; A.dead = A.crouch = A.prone = A.slide = 0; rig.hit.loose = false; }

// The moment a ball lands: which way to go down. (hx, hz) is the ball's direction in the world.
function takeHit(rig, s) {
  const A = rig.a, H = rig.hit, c = Math.cos(s.yaw), n = Math.sin(s.yaw); A.out = 0;
  let x = s.hit ? s.hit.x * c - s.hit.z * n : 0, z = s.hit ? s.hit.x * n + s.hit.z * c : 1; const l = Math.hypot(x, z); if (l < 0.01) { x = 0; z = 1; } else { x /= l; z /= l; }
  x *= 0.6; const m = Math.hypot(x, z) || 1; H.dir.set(x / m, 0, z / m); if (Math.abs(H.dir.z) < 0.05) H.dir.z = 0.05;
  H.axis.set(H.dir.z, 0, -H.dir.x).normalize(); H.side = Math.random() < 0.5 ? -1 : 1; H.loose = false;
}

// s: {x,y,z,yaw} world place, hit {x,z} the way the ball was going, crouch/prone/slide/air (0 or 1), aiming, pitch, dead, reload 0..1, fired
export function animate(rig, dt, s) {
  const A = rig.a, { rest, at, D } = rig; dt = Math.min(dt, 0.05); A.t += dt;
  if (!A.last) A.last = new V(s.x, s.y, s.z);
  const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
  let dx = s.x - A.last.x, dz = s.z - A.last.z; if (dx * dx + dz * dz > 4) { dx = dz = 0; } // respawn
  A.last.set(s.x, s.y, s.z);
  if (dt > 0) { const lx = (dx * cy - dz * sy) / dt, lz = (dx * sy + dz * cy) / dt, k = damp(14, dt); A.vx += (lx - A.vx) * k; A.vz += (lz - A.vz) * k; }
  if (A.lastYaw === null) A.lastYaw = s.yaw;
  let dy = s.yaw - A.lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); A.lastYaw = s.yaw; A.turn += (Math.min(6, Math.abs(dy) / Math.max(dt, 0.001)) - A.turn) * damp(8, dt);
  if (s.dead && A.out < 0) takeHit(rig, s); else if (!s.dead && A.out >= 0) revive(rig);
  if (A.out >= 0) A.out += dt;
  const speed = Math.hypot(A.vx, A.vz), alive = s.dead ? 0 : 1, HIT = rig.hit;
  // Going down: the chest snaps back (jolt), the knees give, the body drops and settles with one small bounce.
  const T0 = 0.10, T1 = 0.62, o = Math.max(0, A.out), jolt = alive ? 0 : Math.sin(Math.min(1, o / 0.26) * Math.PI) * 0.75 * Math.exp(-o * 1.5);
  const dropT = clamp((o - T0) / (T1 - T0), 0, 1), after = Math.max(0, o - T1), low = 1 - A.prone;
  const fall = alive ? 0 : (dropT * dropT * (1.25 - 0.25 * dropT) - (after > 0 ? Math.sin(Math.min(1, after / 0.22) * Math.PI) * 0.05 : 0)) * low, buckle = alive ? 0 : Math.sin(dropT * Math.PI) * low, onBack = HIT.dir.z > 0 ? 1 : 0;
  const go = (k, v, r) => { A[k] += (v - A[k]) * damp(r, dt); };
  go('crouch', alive && s.crouch ? 1 : 0, alive ? 9 : 6); if (alive) go('prone', s.prone ? 1 : 0, 7); go('slide', s.slide && alive ? 1 : 0, 12); go('air', s.air && alive ? 1 : 0, 12);
  go('aim', (s.aiming || s.crouch) && alive ? 1 : 0, 8); go('dead', s.dead ? 1 : 0, 16); go('pitch', s.pitch || 0, 14); go('reload', s.reload ? 1 : 0, 9);
  if (s.fired) A.kick = 1; A.kick = Math.max(0, A.kick - dt * 9);
  const move = clamp(speed / 1.2, 0, 1) * alive, run = clamp((speed - 3.4) / 2.6, 0, 1); go('run', run, 7);

  // ---- hips
  const stepLen = lerp(0.36, 0.84, clamp(speed / 7, 0, 1)) * lerp(1, 0.72, A.crouch);
  const pace = speed > 0.15 ? speed / (2 * stepLen) : A.turn > 0.8 ? 0.9 : 0; A.phase = (A.phase + pace * dt) % 1;
  const ph = A.phase * Math.PI * 2, breath = Math.sin(A.t * 1.9);
  const bob = move * (Math.cos(ph * 2) * lerp(0.018, 0.04, A.run));
  const drop = 0.42 * A.crouch + 0.1 * A.aim * (1 - A.crouch) * 0.5 + 0.07 * A.run + 0.5 * A.slide;
  const hip = rig.hip || (rig.hip = new V()); hip.set(Math.sin(ph) * 0.018 * move, bob - drop + breath * 0.003 * alive, 0);
  if (!alive) { hip.y -= buckle * 0.26 + fall * (onBack ? 0.10 : 0.03); hip.addScaledVector(HIT.dir, jolt * 0.10); }
  const lean = 0.05 + 0.26 * A.run * move * (A.vz < 0 ? 1 : -0.3) + 0.2 * A.crouch - 0.55 * A.slide + 0.08 * A.aim;
  const hipYaw = clamp(Math.atan2(-A.vx, Math.abs(A.vz) + 0.8) * 0.45, -0.5, 0.5) * move * (A.vz > 0.2 ? -1 : 1);
  D.hips.setFromEuler(e1.set(-lean * 0.35, hipYaw + Math.sin(ph) * 0.07 * move, Math.cos(ph) * 0.03 * move, 'YXZ')); at.hips.copy(rest.hips).add(hip);

  // ---- chest and head
  const twist = -0.55 * Math.max(A.aim, 0.45) * alive;
  D.spine.setFromEuler(e1.set(-lean + A.pitch * 0.55 * A.aim * (1 - A.prone) + breath * 0.012 * alive + A.kick * 0.03, twist - Math.sin(ph) * 0.05 * move, -Math.sin(ph) * 0.02 * move, 'YXZ'));
  if (!alive) { D.spine.premultiply(q1.setFromAxisAngle(HIT.axis, jolt * 0.95 - buckle * 0.22)); D.hips.premultiply(q1.setFromAxisAngle(HIT.axis, jolt * 0.22)); }
  const chain = (n, p) => at[n].subVectors(rest[n], rest[p]).applyQuaternion(D[p]).add(at[p]);
  chain('spine', 'hips'); chain('head', 'spine');
  ['upperarm_l', 'upperarm_r'].forEach((n) => chain(n, 'spine'));
  ['thigh_l', 'thigh_r'].forEach((n) => chain(n, 'hips'));
  D.head.setFromEuler(e1.set(A.pitch * 0.85 * (1 - A.prone) - 0.04 + A.prone * 1.25 , -0.1 * A.aim, -0.16 * A.aim * (1 - A.reload), 'YXZ'));
  if (!alive) { D.head.premultiply(q1.setFromAxisAngle(HIT.axis, Math.sin(Math.min(1, o / 0.34) * Math.PI) * 0.95 * Math.exp(-o) - buckle * 0.3)); D.head.multiply(q1.setFromAxisAngle(Y, HIT.side * 0.55 * fall)); }

  // ---- legs: stance foot stays put on the ground, swing foot arcs forward
  const dirX = speed > 0.1 ? A.vx / speed : 0, dirZ = speed > 0.1 ? A.vz / speed : -1;
  for (const side of ['_l', '_r']) {
    const L = side === '_l', sgn = L ? -1 : 1; const p = (A.phase + (L ? 0 : 0.5)) % 1; let along, lift, toe;
    if (p < 0.5) { along = lerp(0.5, -0.5, p * 2); lift = 0; toe = p > 0.36 ? -(p - 0.36) * 3.4 : p < 0.08 ? (0.08 - p) * 3 : 0; }
    else { const t = (p - 0.5) * 2; along = lerp(-0.5, 0.5, ease(t)); lift = Math.sin(t * Math.PI); toe = t < 0.5 ? -0.5 * (1 - t * 2) : 0.24 * (t - 0.5) * 2; }
    const m = move, T = a1; const f = rest['foot' + side];
    const idleZ = (L ? -0.13 : 0.15) * Math.max(A.aim, A.crouch), idleX = sgn * (0.035 + 0.05 * A.aim + 0.04 * A.crouch);
    const lf = lift * (m * lerp(0.09, 0.24, A.run) + (m < 0.2 && pace ? 0.05 : 0));
    T.set(f.x + idleX * (1 - m * 0.6) + dirX * along * stepLen * m, f.y + lf, f.z + idleZ * (1 - m) + dirZ * along * stepLen * m + 0.02);
    if (A.slide > 0.01) T.lerp(a2.set(f.x + sgn * 0.02, f.y + (L ? 0.03 : 0.1), L ? -0.78 : -0.32), A.slide);
    if (A.air > 0.01) T.lerp(a2.set(f.x, f.y + (L ? 0.26 : 0.1), L ? -0.18 : 0.2), A.air);
    if (A.prone > 0.01) T.lerp(a2.set(f.x + sgn * 0.12, f.y + 0.02 + Math.max(0, Math.sin(ph + (L ? 0 : Math.PI))) * 0.22 * move, 0.02), A.prone);
    if (!alive) { // one knee stays bent, legs fall apart
      const bent = L === HIT.side < 0; T.x += sgn * 0.10 * fall; T.y += fall * (bent ? (onBack ? 0.24 : 0.10) : 0.03); T.z += buckle * 0.10 * (bent ? -1 : 1) - fall * (bent && onBack ? 0.10 : 0);
    }
    const target = rig['t' + side] || (rig['t' + side] = new V()); target.copy(T);
    limb(rig, 'thigh', 'shin', 'foot', target, a6.set(sgn * (0.22 + fall * 0.5) + hipYaw * -0.3, 0.1, -1).clone(), side);
    // sole: level on the ground, rolls over the toes when pushing off
    D['foot' + side].setFromEuler(e1.set(toe * m * lerp(0.7, 1.2, A.run) + 0.9 * A.slide - 1.2 * A.prone - 0.4 * A.air - 0.7 * fall, (hipYaw * 0.6 - sgn * 0.14), 0, 'YXZ'));
  }

  // ---- marker, held against the shoulder when aiming and across the chest when running
  const M = rig.markerPos, R = a1, ready = (1 - A.aim) * (1 - A.crouch * 0.6);
  R.set(lerp(0.06, 0.105, A.aim), lerp(1.13, 1.255, A.aim) + Math.sin(ph * 2) * 0.012 * move, lerp(-0.21, -0.275, A.aim) + A.kick * 0.035);
  R.x += Math.sin(ph) * 0.03 * move * ready;
  const eul = e1.set(lerp(-0.42, A.pitch * 0.45, A.aim) + A.kick * 0.05 + A.reload * 0.28, lerp(0.5, 0, A.aim), lerp(0.16, 0, A.aim) - A.reload * 0.35, 'YXZ');
  q1.setFromEuler(eul);
  // follow the chest (without its sideways twist) so crouching and leaning carry the marker along
  q2.setFromEuler(e1.set(-lean * 0.7 + A.pitch * 0.5 * A.aim, 0, 0)); R.sub(rest.spine).applyQuaternion(q2).add(at.spine);
  if (A.prone > 0.01) { R.lerp(a2.set(0.07, 1.62, -0.16), A.prone); q1.slerp(q2.setFromAxisAngle(X, 1.5), A.prone); }
  M.lerp(R, damp(26, dt)); rig.markerQ.slerp(q1, damp(24, dt));

  // ---- arms
  const reach = (v, out) => out.copy(v).applyQuaternion(rig.markerQ).add(M);
  const rw = rig.rw || (rig.rw = new V()), lw = rig.lw || (rig.lw = new V());
  reach(GRIP.rightWrist, rw); reach(GRIP.leftWrist, lw);
  if (A.reload > 0.01) { // off hand goes to the belt for a pod, then up to the loader
    const r = clamp(s.reload || 0, 0, 1), up = ease(clamp((r - 0.18) / 0.2, 0, 1)) * (1 - ease(clamp((r - 0.82) / 0.16, 0, 1)));
    const belt = a2.set(-0.2, rest.hips.y + 0.02 + hip.y, 0.08); const load = reach(GRIP.hopper, a3).add(a4.set(-0.03, 0.06, 0.02));
    lw.lerp(belt.lerp(load, up), A.reload);
  }
  if (!alive) { // arms are thrown up by the hit, then land out to the sides
    const fl = ease(clamp(o / 0.16, 0, 1)), g = HIT.dir, r = (h, x, y) => { a2.set(x, at.spine.y + y, 0).addScaledVector(g, 0.10 * fall - 0.32 * (1 - dropT)); h.lerp(a2, fl); };
    r(rw, lerp(0.42, 0.56, dropT), lerp(0.44, HIT.side > 0 ? 0.52 : 0.02, dropT)); r(lw, lerp(-0.46, -0.58, dropT), lerp(0.52, HIT.side > 0 ? 0.0 : 0.48, dropT));
  }
  limb(rig, 'upperarm', 'forearm', 'hand', rw, a6.set(0.75, -1, 0.35).clone(), '_r');
  limb(rig, 'upperarm', 'forearm', 'hand', lw, a6.set(-0.8, -1, 0.1).clone(), '_l');
  for (const side of ['_l', '_r']) { // fingers point at what they hold
    const L = side === '_l', g = reach(L ? GRIP.left : GRIP.right, a3), h = at['hand' + side];
    if (!alive || L && A.reload > 0.3) { D['hand' + side].copy(D['forearm' + side]); continue; }
    a5.subVectors(rest['hand' + side], rest['forearm' + side]).normalize(); a6.subVectors(g, h); a6.y -= 0.01; a6.normalize();
    q1.setFromUnitVectors(a5, a6); D['hand' + side].copy(D['forearm' + side]).slerp(q1, 0.75);
  }

  // ---- write it to the skeleton
  for (const n of rig.order) {
    const bone = rig.bones[n], W = rig.W[n]; W.copy(D[n]).multiply(rig.restQ[n]);
    const par = bone.parent && bone.parent.isBone ? rig.W[bone.parent.name] : rig.parentRestQ[n];
    bone.quaternion.copy(par).invert().multiply(W);
  }
  const root = rig.bones.hips; if (!rig.hipHome) { rig.hipHome = root.position.clone(); rig.hipInv = new Q().copy(rig.parentRestQ.hips || new Q()).invert(); rig.hipScale = 1; root.parent.updateMatrixWorld(true); const sc = root.parent.getWorldScale(a1).x; rig.hipScale = 1 / sc; }
  root.position.copy(a1.copy(hip).applyQuaternion(rig.hipInv).multiplyScalar(rig.hipScale)).add(rig.hipHome);
  const H = rig.holder; H.rotation.set(-Math.PI * 0.485 * A.prone, 0, 0); H.position.set(0, 0.17 * A.prone, 0.55 * A.prone);
  if (!alive) { // tip over about the feet, which slide out the other way
    H.quaternion.premultiply(q1.setFromAxisAngle(HIT.axis, fall * 1.53)); H.position.y += 0.13 * fall; H.position.addScaledVector(HIT.dir, -0.38 * fall);
  }
  if (rig.marker && !alive) { // the marker is let go: it flips up, drops and comes to rest on its side
    const K = HIT;
    if (!K.loose) { K.loose = true; K.gun.copy(rig.marker.position); K.gunQ.copy(rig.marker.quaternion); K.gunV.copy(K.dir).multiplyScalar(0.7); K.gunV.x += 0.9 * K.side; K.gunV.y = 2.1; K.spin.set(5.5, 3 * K.side, 7 * K.side); K.rest = 0; }
    if (K.rest < 1) {
      K.gunV.y -= 9.8 * dt; K.gun.addScaledVector(K.gunV, dt);
      if (K.gun.y < 0.07) { K.gun.y = 0.07; if (K.gunV.y < -1) K.gunV.set(K.gunV.x * 0.5, -K.gunV.y * 0.25, K.gunV.z * 0.5); else { K.gunV.set(0, 0, 0); } K.spin.multiplyScalar(0.3); K.rest += dt * 3; K.gunQ.slerp(q2.setFromEuler(e1.set(0, 0.8 * K.side, Math.PI / 2 * K.side)), damp(16, dt)); }
      else { a5.copy(K.spin); const w = a5.length(); if (w > 0.01) K.gunQ.premultiply(q2.setFromAxisAngle(a5.divideScalar(w), w * dt)); }
    }
    rig.marker.position.copy(K.gun); rig.marker.quaternion.copy(K.gunQ);
  } else if (rig.marker) { rig.marker.position.copy(M).applyQuaternion(H.quaternion).add(H.position); rig.marker.quaternion.copy(H.quaternion).multiply(rig.markerQ); }
}
