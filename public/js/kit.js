// Loads models/kit.glb and models/extras.glb (made in Blender, source in tools/models) and places their
// props over the simple shapes the maps are built from. The simple shapes stay as
// the collision shapes; they are just no longer drawn.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function createKit() {
  const parts = {};
  await Promise.all(['kit', 'extras', 'marker', 'hands'].map(async (file) => {
    try {
      const gltf = await new GLTFLoader().loadAsync('models/' + file + '.glb');
      gltf.scene.updateMatrixWorld(true);
      for (const node of [...gltf.scene.children]) { node.position.set(0, 0, 0); parts[node.name] = node; }
    } catch (err) { console.warn('prop kit did not load, using simple shapes', file, err); }
  }));
  const tints = new Map();
  function tinted(mat, hex) {
    const key = mat.uuid + hex;
    if (!tints.has(key)) { const m = mat.clone(); m.name = mat.name; m.color.set(hex); tints.set(key, m); }
    return tints.get(key);
  }
  // opts: yaw, scale (number or [x,y,z]), team (hex for the team coloured parts), tint {surface: hex}, collide false
  function place(group, name, x, y, z, opts = {}) {
    const src = parts[name]; if (!src) return null;
    const o = src.clone(true); const s = opts.scale ?? 1;
    o.position.set(x, y, z); o.rotation.set(opts.pitch || 0, opts.yaw || 0, 0, 'YXZ');
    if (Array.isArray(s)) o.scale.set(...s); else o.scale.setScalar(s);
    o.traverse((m) => {
      if (!m.isMesh) return;
      if (opts.team !== undefined && /team/.test(m.material.name)) m.material = tinted(m.material, opts.team);
      if (opts.tint) for (const k of Object.keys(opts.tint)) if (m.material.name.includes(k)) m.material = tinted(m.material, opts.tint[k]);
      m.castShadow = opts.shadow !== false; m.receiveShadow = true; m.userData.kit = true;
      if (/leaves|needles|palm_green/.test(m.material.name)) m.receiveShadow = false;
    });
    group.add(o); return o;
  }
  // Many copies of one small prop. fill(mesh, materialName) sets the matrices and colours.
  function instances(group, name, count, fill) {
    const src = parts[name]; if (!src || !count) return;
    src.traverse((m) => {
      if (!m.isMesh) return; const mesh = new THREE.InstancedMesh(m.geometry, m.material, count); mesh.name = name;
      fill(mesh, m.material.name); mesh.castShadow = false; mesh.receiveShadow = false; mesh.computeBoundingSphere(); mesh.raycast = () => {}; group.add(mesh);
    });
  }
  // Run a builder, hide what it drew, and return true if the model can take its place.
  function over(group, names, build) {
    const n = group.children.length; build();
    if (![].concat(names).every((k) => parts[k])) return false;
    for (let i = n; i < group.children.length; i++) group.children[i].traverse((o) => { o.userData.replaced = true; });
    return true;
  }
  // The point on a drawn prop near a hit on its simple shape, or null when no prop is there.
  const caster = new THREE.Raycaster(), box = new THREE.Box3(), cache = new WeakMap();
  function surfaceAt(root, point, dir) {
    if (!cache.has(root)) {
      const list = []; root.updateMatrixWorld(true);
      root.traverse((o) => { if (o.isMesh && o.userData.kit && !/leaves|needles|palm_green/.test(o.material.name)) list.push({ o, box: new THREE.Box3().setFromObject(o).expandByScalar(0.45) }); });
      cache.set(root, list);
    }
    const near = cache.get(root).filter((k) => k.box.containsPoint(point)).map((k) => k.o); if (!near.length) return null;
    caster.ray.origin.copy(point).addScaledVector(dir, -0.7); caster.ray.direction.copy(dir); caster.near = 0; caster.far = 2;
    const hit = caster.intersectObjects(near, false)[0]; if (!hit || !hit.face) return null;
    return { point: hit.point, normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld) };
  }
  return { parts, place, instances, over, surfaceAt, has: (n) => !!parts[n] };
}
