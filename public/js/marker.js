// The marker and the first person arms (built by tools/models/marker.py): surface detail for the
// close-up copy, and a single-mesh copy for every other player so each one costs one draw call.
import * as THREE from 'three';

const TEAM_HEX = { red: 0xd2161c, blue: 0x1747c8 };

function canvas(n, draw) { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); return c; }
function texture(c, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
// Turn a tiling grey height function into a normal map.
function normals(n, height, power) {
  return texture(canvas(n, (g) => {
    const h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = height(x, y);
    const im = g.createImageData(n, n), at = (x, y) => h[((y + n) % n) * n + (x + n) % n];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * power, dy = (at(x, y + 1) - at(x, y - 1)) * power, l = 1 / Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
      im.data[i] = 127.5 + dx * l * 127.5; im.data[i + 1] = 127.5 + dy * l * 127.5; im.data[i + 2] = 127.5 + l * 127.5; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }));
}
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// Dark urban camo, drawn as wrapped blobs so it tiles.
const camo = () => texture(canvas(256, (g, n) => {
  g.fillStyle = '#3a3f45'; g.fillRect(0, 0, n, n);
  for (const [col, count, size] of [['#24282d', 17, 30], ['#555b62', 11, 20], ['#15181b', 12, 19]]) {
    g.fillStyle = col;
    for (let i = 0; i < count; i++) {
      const x = rnd() * n, y = rnd() * n, pts = Array.from({ length: 9 }, (_, k) => { const a = k / 9 * 6.283, r = size * (0.45 + rnd() * 0.85); return [Math.cos(a) * r * 1.5, Math.sin(a) * r * 0.8]; });
      for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); pts.forEach(([px, py], k) => { const q = pts[(k + 1) % 9]; g.quadraticCurveTo(x + ox + px, y + oy + py, x + ox + (px + q[0]) / 2, y + oy + (py + q[1]) / 2); }); g.fill(); }
    }
  }
}), true);

export function dressMarker(kit) {
  if (!kit.has('marker') || !kit.has('hand_right')) return null;
  const weave = normals(64, (x, y) => ((x >> 1) + (y >> 1)) % 2 ? 1 : 0, 0.35); weave.repeat.set(2, 2);
  const grain = normals(128, () => rnd(), 0.4), camoMap = camo();
  const done = new Set();
  for (const part of ['marker', 'hand_right', 'hand_left']) kit.parts[part].traverse((o) => {
    if (!o.isMesh || done.has(o.material)) return;
    const m = o.material, is = (k) => m.name.includes(k); done.add(m);
    if (is('sleeve')) { m.map = camoMap; m.normalMap = weave; m.normalScale.set(0.5, 0.5); m.color.set(0xffffff); }
    else if (is('glove') || is('cuff') || is('band')) { m.normalMap = weave; m.normalScale.set(0.6, 0.6); }
    else if (is('rubber') || is('gun_body') || is('gun_dark')) { m.normalMap = grain; m.normalScale.set(0.25, 0.25); }
    else if (is('carbon')) { m.normalMap = weave; m.normalScale.set(0.9, 0.9); m.roughness = 0.35; }
    else if (is('lens')) { m.transparent = true; m.opacity = 0.09; m.depthWrite = false; m.side = THREE.DoubleSide; }
    m.needsUpdate = true;
  });

  // ---- one mesh with vertex colours for everybody else
  const src = []; kit.parts.marker_lo.traverse((o) => { if (o.isMesh && !o.material.name.includes('lens')) src.push(o); });
  const count = src.reduce((n, o) => n + o.geometry.attributes.position.count, 0), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), index = [], col = { red: new Float32Array(count * 3), blue: new Float32Array(count * 3) };
  const v = new THREE.Vector3(), c = new THREE.Color(); let at = 0;
  for (const o of src) {
    const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, team = o.material.name.includes('team');
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).toArray(pos, (at + i) * 3); v.fromBufferAttribute(n, i).toArray(nor, (at + i) * 3); }
    for (const t of ['red', 'blue']) { if (team) c.set(TEAM_HEX[t]); else c.copy(o.material.color).multiplyScalar(1.5); for (let i = 0; i < p.count; i++) c.toArray(col[t], (at + i) * 3); }
    for (let i = 0; i < o.geometry.index.count; i++) index.push(o.geometry.index.getX(i) + at);
    at += p.count;
  }
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3), I = new THREE.BufferAttribute(new Uint32Array(index), 1), geo = {};
  for (const t of ['red', 'blue']) { const g = geo[t] = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('color', new THREE.BufferAttribute(col[t], 3)); g.setIndex(I); g.computeBoundingSphere(); }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.45 });
  return {
    third(team) { const m = new THREE.Mesh(geo[team === 'blue' ? 'blue' : 'red'], mat); m.name = 'markerMesh'; return m; },
    setTeam(holder, team) { holder?.traverse((o) => { if (o.name === 'markerMesh') o.geometry = geo[team === 'blue' ? 'blue' : 'red']; }); }
  };
}
