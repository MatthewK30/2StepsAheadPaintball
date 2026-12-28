// Everything the paint does: glossy splats that stick to what was hit, droplets
// that burst out of the ball, and the streak behind a ball in flight.
import * as THREE from 'three';

const V = THREE.Vector3;
const MAX_SPLATS = 140, MAX_DROPS = 160;
const TEAM = { red: new THREE.Color(0xe3161f), blue: new THREE.Color(0x1467f2) };
const Z = new V(0, 0, 1);

// Four splat shapes in one texture. Height goes to alpha and to a bump map, so the paint looks thick and wet.
function splatTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N * 2; const g = c.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * N + N / 2, oy = (k >> 1) * N + N / 2;
    const blob = (x, y, r) => { const s = g.createRadialGradient(ox + x, oy + y, 0, ox + x, oy + y, r); s.addColorStop(0, 'rgba(255,255,255,1)'); s.addColorStop(0.62, 'rgba(255,255,255,1)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.beginPath(); g.arc(ox + x, oy + y, r, 0, 7); g.fill(); };
    blob(0, 0, 50);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2 + rnd() * 0.5, len = 44 + rnd() * rnd() * 74, w = 5 + rnd() * 9;
      for (let t = 0.3; t <= 1; t += 0.05) blob(Math.cos(a) * len * t, Math.sin(a) * len * t, w * (1.5 - t * 0.95));
      if (rnd() > 0.35) blob(Math.cos(a) * (len + 8), Math.sin(a) * (len + 8), 3 + rnd() * 5);
    }
    for (let i = 0; i < 14; i++) { const a = rnd() * 7, d = 55 + rnd() * 62; blob(Math.cos(a) * d, Math.sin(a) * d, 1.5 + rnd() * 4.5); }
  }
  const im = g.getImageData(0, 0, N * 2, N * 2), h = new Float32Array(im.data.length / 4);
  for (let i = 0; i < h.length; i++) h[i] = im.data[i * 4 + 3] / 255;
  const W = N * 2, nor = g.createImageData(W, W);
  // soften the height so the rim is rounded, then turn it into a normal map with the mask in alpha
  const soft = h.slice(); for (let r = 0; r < 3; r++) { const s = soft.slice(); for (let y = 2; y < W - 2; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; soft[i] = (s[i] * 2 + s[i - 2] + s[i + 2] + s[i - 2 * W] + s[i + 2 * W]) / 6; } }
  for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, dx = (soft[i - 1] - soft[i + 1]) * 5, dy = (soft[i + W] - soft[i - W]) * 5, l = 1 / Math.hypot(dx, dy, 1);
    nor.data[i * 4] = 127.5 + dx * l * 127.5; nor.data[i * 4 + 1] = 127.5 + dy * l * 127.5; nor.data[i * 4 + 2] = 127.5 + l * 127.5; nor.data[i * 4 + 3] = 255;
  }
  const mask = document.createElement('canvas'); mask.width = mask.height = W; const mg = mask.getContext('2d'), md = mg.createImageData(W, W);
  for (let i = 0; i < h.length; i++) { const v = Math.max(0, Math.min(1, (h[i] - 0.35) * 4)) * 255; md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = v; md.data[i * 4 + 3] = 255; }
  mg.putImageData(md, 0, 0); g.putImageData(nor, 0, 0);
  const cut = document.createElement('canvas'); cut.width = cut.height = W; for (let i = 0; i < h.length; i++) { md.data[i * 4 + 3] = md.data[i * 4]; md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255; } cut.getContext('2d').putImageData(md, 0, 0);
  const a = new THREE.CanvasTexture(mask), n = new THREE.CanvasTexture(c); a.anisotropy = n.anisotropy = 4; return [a, n, cut.toDataURL()];
}

export function createPaint(scene) {
  const [mask, normal, maskURL] = splatTexture();
  const mat = new THREE.MeshStandardMaterial({ alphaMap: mask, normalMap: normal, transparent: true, depthWrite: false, roughness: 0.22, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, envMapIntensity: 1.1 });
  const quad = new THREE.PlaneGeometry(1, 1); const shape = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPLATS * 2), 2); quad.setAttribute('shape', shape);
  mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 shape;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvAlphaMapUv = uv * 0.5 + shape; vNormalMapUv = uv * 0.5 + shape;'); };
  const splats = new THREE.InstancedMesh(quad, mat, MAX_SPLATS); splats.name = 'paintSplats'; splats.frustumCulled = false; splats.receiveShadow = true; splats.renderOrder = 3; splats.count = 0;
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.25 }), MAX_DROPS); drops.name = 'paintDrops'; drops.frustumCulled = false; drops.count = MAX_DROPS;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new V(), p = new V(), n = new V(), u = new V();
  const list = Array.from({ length: MAX_SPLATS }, () => ({ age: 9, life: 0, size: 0, pos: new V(), q: new THREE.Quaternion() }));
  const parts = Array.from({ length: MAX_DROPS }, () => ({ life: 0, pos: new V(), vel: new V(), size: 0 }));
  M.makeScale(0, 0, 0); for (let i = 0; i < MAX_DROPS; i++) { drops.setMatrixAt(i, M); drops.setColorAt(i, TEAM.red); } for (let i = 0; i < MAX_SPLATS; i++) splats.setColorAt(i, TEAM.red);
  scene.add(splats, drops); let next = 0, nextDrop = 0, liveDrops = 0;

  function burst(team, x, y, z, nx, ny, nz, count = 11, power = 1) {
    n.set(nx, ny, nz); if (n.lengthSq() < 0.01) n.set(0, 1, 0); n.normalize();
    for (let i = 0; i < count; i++) {
      const k = nextDrop; nextDrop = (nextDrop + 1) % MAX_DROPS; const d = parts[k]; d.life = 0.35 + Math.random() * 0.3; d.pos.set(x, y, z); d.size = 0.008 + Math.random() * 0.016;
      d.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(5 * power).addScaledVector(n, (1 + Math.random() * 3) * power); drops.setColorAt(k, TEAM[team] || TEAM.red);
    }
    drops.instanceColor.needsUpdate = true; liveDrops = MAX_DROPS;
  }
  return {
    burst, maskURL,
    splat(team, x, y, z, nx, ny, nz, size) {
      const i = next; next = (next + 1) % MAX_SPLATS; const o = list[i]; n.set(nx, ny, nz); if (n.lengthSq() < 0.01) n.set(0, 1, 0); n.normalize();
      o.age = 0; o.size = size * (1.5 + Math.random() * 0.5); o.pos.set(x, y, z).addScaledVector(n, 0.006 + (i % 9) * 0.0006);
      o.q.setFromUnitVectors(Z, n).multiply(q2.setFromAxisAngle(Z, Math.random() * 6.28));
      const k = Math.floor(Math.random() * 4); shape.setXY(i, (k % 2) * 0.5, (k >> 1) * 0.5); shape.needsUpdate = true; splats.setColorAt(i, TEAM[team] || TEAM.red); splats.instanceColor.needsUpdate = true;
      splats.count = Math.max(splats.count, i + 1); burst(team, x, y, z, nx, ny, nz);
    },
    update(dt) {
      let dirty = false;
      for (let i = 0; i < splats.count; i++) { const o = list[i]; if (o.age > 0.2) continue; o.age += dt; const t = Math.min(1, o.age / 0.12), k = o.size * (1 - Math.pow(1 - t, 3) * 0.75); M.compose(o.pos, o.q, s.setScalar(k)); splats.setMatrixAt(i, M); dirty = true; }
      if (dirty) splats.instanceMatrix.needsUpdate = true;
      if (!liveDrops) return; liveDrops = 0;
      for (let i = 0; i < MAX_DROPS; i++) { const d = parts[i]; if (d.life > 0) { d.life -= dt; d.vel.y -= 11 * dt; d.pos.addScaledVector(d.vel, dt); if (d.pos.y < 0.01) d.life = 0; liveDrops++; } M.compose(d.pos, q.identity(), s.setScalar(d.life > 0 ? d.size * Math.min(1, d.life * 6) : 0)); drops.setMatrixAt(i, M); }
      drops.instanceMatrix.needsUpdate = true;
    },
    clear() { splats.count = 0; next = 0; parts.forEach((d) => { d.life = 0; }); liveDrops = 1; }
  };
}

// The ball in flight. It leaves the end of the barrel and joins the true flight path within a few metres.
export function createBall(geometry, material) {
  const mesh = new THREE.Mesh(geometry, material); mesh.visible = false;
  const g = new THREE.CylinderGeometry(0.034, 0.004, 1, 8, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, 0.5);
  const streak = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false })); streak.visible = false; streak.frustumCulled = false;
  return { mesh, streak, offset: new V(), travelled: 0 };
}
const back = new V(), from = new V();
export function drawBall(p, step) {
  p.travelled += step; const f = Math.max(0, 1 - p.travelled / 9);
  p.mesh.position.copy(p.pos).addScaledVector(p.offset, f * f);
  back.copy(p.vel).negate().normalize(); p.streak.position.copy(p.mesh.position); p.streak.quaternion.setFromUnitVectors(Z, back);
  p.streak.scale.set(1, 1, Math.max(0.01, Math.min(1.5, p.travelled * 0.7)));
}
export { TEAM };
