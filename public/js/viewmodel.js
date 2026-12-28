// First person marker and arms. Every movement is a spring or a blend, so states
// (walk, sprint, slide, dive, fire, reload) flow into each other and nothing snaps.
import * as THREE from 'three';

const V = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (r, dt) => 1 - Math.exp(-r * dt);

// Grip points measured on models/marker.glb, in the marker's own metres.
const RIGHT = new V(0, 0.222, 0.108), LEFT = new V(0, 0.236, -0.042), HOPPER = new V(-0.074, 0.401, -0.005);
// Middle of the red dot sight, and how far from the eye it sits when aiming.
const SIGHT = new V(0, 0.4335, 0), EYE = 0.2;

export function createViewmodel({ group, kit, scale, offset, base, team }) {
  const rig = new THREE.Group(); rig.name = 'viewmodel'; rig.scale.setScalar(scale); rig.position.copy(offset); group.add(rig);
  const own = (o) => o && o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; m.userData.coverCull = false; m.frustumCulled = false; } });
  const right = kit.place(rig, 'hand_right', RIGHT.x, RIGHT.y, RIGHT.z, { team }), left = kit.place(rig, 'hand_left', LEFT.x, LEFT.y, LEFT.z, { team });
  const pod = kit.place(rig, 'pod', 0, 0, 0, { team }), lid = kit.place(rig, 'podlid', 0, 0, 0, { team }); [right, left, pod, lid].forEach(own);
  if (right) right.rotation.set(-0.12, 0, 0); if (pod) pod.visible = false; if (lid) lid.visible = false;
  const balls = []; const bg = new THREE.SphereGeometry(0.0115, 10, 8), bm = new THREE.MeshStandardMaterial({ color: team, roughness: 0.3 });
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(bg, bm); b.visible = false; own(b); rig.add(b); balls.push(b); }
  const st = { sprint: 0, crouch: 0, slide: 0, dive: 0, reload: 0, tuck: 0, kick: 0, kickV: 0, swayX: 0, swayY: 0, land: 0, move: 0, t: 0, yaw: null, pitch: 0, air: 0, show: 1, strafe: 0, ads: 0 };
  const sight = new V().copy(SIGHT).multiplyScalar(scale).add(offset).multiplyScalar(group.scale.x), aimed = new V(-sight.x, -sight.y, -EYE - sight.z), aimedEuler = new V();
  const h = new V(), pp = new V(), e = new THREE.Euler();

  return {
    rig, state: st,
    fire() { st.kickV += 13; },
    muzzle(out) { out.set(0, 0.336, -0.392); return rig.localToWorld(out); },
    // s: moving 0..1, bob (radians walked), sprint, crouch, slide, dive, air (bool), reload (0..1 or -1), yaw, pitch, tuck 0..1, landDip, strafe -1..1, show
    update(dt, s) {
      st.t += dt; const go = (k, v, r) => { st[k] += (v - st[k]) * damp(r, dt); };
      const busy = s.reload >= 0;
      go('sprint', s.sprint && !busy ? 1 : 0, s.sprint ? 8 : 12); go('crouch', s.crouch ? 1 : 0, 9); go('slide', s.slide ? 1 : 0, 11); go('dive', s.dive ? 1 : 0, 11);
      go('reload', busy ? 1 : 0, 9); go('tuck', s.tuck, 12); go('move', s.moving, 9); go('land', s.landDip * 3, 16); go('air', s.air ? 1 : 0, 9); go('show', s.show ? 1 : 0, 10); go('strafe', s.strafe, 7);
      // aiming: a constant-time blend, so the sight always arrives after the same 0.15 s
      st.ads = clamp(st.ads + (s.ads ? dt / 0.15 : -dt / 0.13), 0, 1);
      if (st.yaw === null) { st.yaw = s.yaw; st.pitch = s.pitch; }
      const dy = clamp(Math.atan2(Math.sin(s.yaw - st.yaw), Math.cos(s.yaw - st.yaw)), -0.2, 0.2), dp = clamp(s.pitch - st.pitch, -0.2, 0.2); st.yaw = s.yaw; st.pitch = s.pitch;
      const inv = dt > 0 ? 1 / dt : 0; go('swayX', clamp(dy * inv * 0.011, -0.055, 0.055), 11); go('swayY', clamp(dp * inv * 0.011, -0.05, 0.05), 11);
      // recoil: a stiff spring, solved in small steps so it is the same at any frame rate
      for (let left = Math.min(dt, 0.05); left > 0; left -= 0.004) { const k = Math.min(0.004, left); st.kickV += (-st.kick * 520 - st.kickV * 30) * k; st.kick += st.kickV * k; }
      const w = st.move * (1 - st.air) * (1 - st.slide) * (1 - st.dive), amp = lerp(1, 0.55, st.crouch), run = st.sprint;
      const bx = Math.sin(s.bob) * w * amp * lerp(0.0095, 0.026, run), by = -Math.abs(Math.cos(s.bob)) * w * amp * lerp(0.010, 0.021, run) + w * 0.006, br = Math.sin(st.t * 1.7) * 0.0022 * (1 - w);
      const R = st.reload, K = st.kick;
      group.position.set(
        base.x + bx + st.swayX * 0.5 - run * 0.075 - st.slide * 0.05 - R * 0.085,
        base.y + by + br - st.land * 0.35 + st.swayY * 0.35 - run * 0.055 - st.crouch * 0.004 + st.slide * 0.035 - st.dive * 0.07 + st.air * 0.012 - R * 0.035 - (1 - st.show) * 0.45,
        base.z + K * 0.115 + run * 0.045 + st.tuck * 0.13 + st.dive * 0.06 + R * 0.02
      );
      e.set(
        -0.02 + K * 0.10 + st.swayY * 0.9 - run * 0.30 + by * 0.8 + st.slide * 0.05 - st.dive * 0.2 - st.land * 0.35 + R * 0.24 + st.tuck * 0.32,
        0.045 + st.swayX * 1.1 + run * 0.62 + bx * 1.2 + st.slide * 0.12 + R * 0.20 + st.tuck * 0.25,
        st.swayX * 1.3 - st.strafe * 0.035 + run * 0.16 + bx * 1.6 + st.slide * 0.38 - R * 0.36 + st.air * 0.03
      );
      if (st.ads > 0) { // bring the sight onto the middle of the screen; a little sway and kick stays so it feels held
        const a = st.ads * st.ads * (3 - 2 * st.ads), low = 1 - a;
        aimedEuler.set(K * 0.028 + st.swayY * 0.10, st.swayX * 0.12, st.swayX * 0.35 - st.strafe * 0.012);
        h.set(aimed.x + bx * 0.10 + st.swayX * 0.03, aimed.y + by * 0.10 + br * 0.25 + st.swayY * 0.02 - Math.sin(a * Math.PI) * 0.018, aimed.z + K * 0.055);
        group.position.lerp(h, a); e.set(e.x * low + aimedEuler.x * a, e.y * low + aimedEuler.y * a, e.z * low + aimedEuler.z * a);
      }
      group.rotation.copy(e);
      if (right) right.position.set(RIGHT.x, RIGHT.y, RIGHT.z);
      if (!left) return;
      // ---- reload: hand drops for a pod, brings it over the hopper, pours, throws it away, takes the grip again
      const p = busy ? s.reload : 1, away = smooth(0, 0.15, p) * (1 - smooth(0.9, 1, p)), up = smooth(0.15, 0.34, p) * (1 - smooth(0.82, 0.93, p)), pour = smooth(0.32, 0.46, p) * (1 - smooth(0.78, 0.86, p));
      const live = busy ? 1 : 0;
      h.copy(LEFT); h.x += -away * live * 0.16; h.y += -away * live * 0.42; h.z += away * live * 0.12;
      pp.set(HOPPER.x - 0.045 - pour * 0.02, HOPPER.y + 0.115 + Math.sin(st.t * 34) * 0.004 * pour, HOPPER.z + 0.05); h.lerp(pp, up * live);
      left.position.copy(h);
      left.rotation.set(lerp(-0.06, 1.0, up * live), lerp(0, 0.3, up * live), -0.3 * pour * up * live);
      if (pod) {
        pod.visible = busy && p > 0.13 && p < 0.92; pod.position.copy(h); pod.rotation.set(lerp(-0.06, 0.45, up * live), lerp(0, -0.35, up * live), lerp(0, -0.3 - pour * 1.4, up * live));
        pod.scale.setScalar(0.92);
      }
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i]; const on = busy && pour > 0.85; b.visible = on; if (!on) continue; const t = (st.t * 3.4 + i / balls.length) % 1;
        b.position.set(HOPPER.x + 0.052 - t * 0.045 + Math.sin(i * 2.1) * 0.012, HOPPER.y + 0.085 - t * t * 0.11, HOPPER.z + 0.03 + Math.cos(i * 1.7) * 0.012 - t * 0.02);
      }
    }
  };
}
