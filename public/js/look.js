// The look of every map: sky, sun, fog, surface textures and static batching.
// Maps are still built by the add*() helpers in game.html. After a map is built,
// bake() turns its hundreds of small meshes into a few large ones. The original
// meshes stay in map.source, off screen, for collisions and paintball hits.
import * as THREE from 'three';

const TEX = 'textures/';
const V = THREE.Vector3;

/* ------------------------------------------------------------- tone curve -- */
// Keeps team colours clean (no grey reds) and rolls off highlights softly.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/,
  `vec3 CustomToneMapping( vec3 color ) {
    color *= toneMappingExposure;
    float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
    vec3 a = color * (1.0 + color / 9.0) / (1.0 + color);
    float lt = l * (1.0 + l / 9.0) / (1.0 + l);
    vec3 b = color * (lt / max(l, 1e-4));
    vec3 c = mix(b, a, 0.62);
    c = clamp(c * 1.32, 0.0, 1.0);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
    return c;
  }`);

/* ------------------------------------------------------------- atmosphere -- */
const c = (hex) => new THREE.Color(hex);
export const ATMOSPHERE = {
  speedball: { sun: [-0.5, 0.62, 0.45], sunColor: 0xfff0d8, sunPower: 3.5, sky: 0xbfd8f5, ground: 0x56683f, hemi: 1.35, top: 0x2f6fc4, mid: 0x9cc6ee, low: 0xdbe8ef, cloud: 0.5, fog: [70, 420], exposure: 0.86, ridge: 0x7d96ab, ridgeH: 0.09 },
  funland: { sun: [-0.62, 0.36, 0.42], sunColor: 0xffd2a0, sunPower: 3.7, sky: 0xd9c8e6, ground: 0x6d6148, hemi: 1.35, top: 0x4a6cae, mid: 0xc9a9c4, low: 0xffd9b8, cloud: 0.58, fog: [60, 330], exposure: 0.88, ridge: 0x9a86a0, ridgeH: 0.07 },
  ghosttown: { sun: [0.56, 0.42, -0.42], sunColor: 0xffd9a6, sunPower: 3.9, sky: 0xd9d3c4, ground: 0x94764c, hemi: 1.3, top: 0x5b8bbd, mid: 0xcbcbbd, low: 0xf0d8ac, cloud: 0.4, fog: [48, 300], exposure: 0.82, ridge: 0xc09a72, ridgeH: 0.12 },
  rooftop: { sun: [-0.55, 0.45, -0.35], sunColor: 0xc3d0ff, sunPower: 2.1, sky: 0x8f8fd8, ground: 0x5a4668, hemi: 1.75, top: 0x141a44, mid: 0x5b4a92, low: 0xe58a78, cloud: 0.42, stars: 0.7, fog: [110, 620], exposure: 1.0, ridge: 0x35305a, ridgeH: 0.0 },
  castle: { sun: [-0.42, 0.62, 0.36], sunColor: 0xb9cdf5, sunPower: 2.7, sky: 0x8ba3cf, ground: 0x4d4a48, hemi: 1.75, top: 0x18264a, mid: 0x4a6390, low: 0xa9a7b4, cloud: 0.66, stars: 0.5, fog: [50, 230], exposure: 1.12, ridge: 0x41506e, ridgeH: 0.13 },
  beachmansion: { sun: [-0.62, 0.32, -0.56], sunColor: 0xffc48a, sunPower: 3.7, sky: 0xc9cbe8, ground: 0x9a7f66, hemi: 1.45, top: 0x3f72b6, mid: 0xe6b7a2, low: 0xffcf96, cloud: 0.5, fog: [120, 700], exposure: 0.84, ridge: 0xa88f98, ridgeH: 0.045 }
};

/* --------------------------------------------------------------- surfaces -- */
// size: metres covered by one tile. normal: bump strength. tint replaces the material colour.
const SURF = {
  turf: { map: 'turf', size: 1.7, normal: 0.75, rough: 0.96, macro: 0.75 },
  concrete: { map: 'concrete', size: 2.6, normal: 0.7, rough: 0.9, macro: 0.7 },
  stone: { map: 'stone', size: 2.3, normal: 0.85, rough: 0.92, macro: 0.85 },
  brick: { map: 'brick', size: 1.8, normal: 1.0, rough: 0.92, macro: 0.8 },
  cobble: { map: 'cobble', size: 1.9, normal: 0.85, rough: 0.82, macro: 0.8 },
  plaster: { map: 'plaster', size: 3.0, normal: 0.55, rough: 0.94, macro: 0.75 },
  planks: { map: 'planks', size: 1.35, normal: 0.95, rough: 0.86, macro: 0.6 },
  metal: { map: 'metal', size: 1.6, normal: 0.45, rough: 0.48, metal: 0.55, macro: 0.45 },
  painted: { map: 'metal', size: 1.8, normal: 0.35, rough: 0.52, metal: 0.05, macro: 0.4 },
  rust: { map: 'rust', size: 2.1, normal: 0.8, rough: 0.78, metal: 0.25, macro: 0.5 },
  corrugated: { map: 'corrugated', size: 1.5, normal: 1.0, rough: 0.55, metal: 0.45, macro: 0.5 },
  sand: { map: 'sand', size: 3.2, normal: 0.6, rough: 0.98, macro: 0.85 },
  dirt: { map: 'dirt', size: 2.8, normal: 0.8, rough: 0.97, macro: 0.85 },
  asphalt: { map: 'asphalt', size: 2.4, normal: 0.8, rough: 0.92, macro: 0.7 },
  vinyl: { map: 'vinyl', size: 1.1, normal: 0.35, rough: 0.34, macro: 0.25, env: 0.9 },
  tile: { map: 'tile', size: 2.4, normal: 0.5, rough: 0.35, macro: 0.3 },
  deck: { map: 'deck', size: 1.5, normal: 0.8, rough: 0.8, macro: 0.55 },
  shingle: { map: 'shingle', size: 1.9, normal: 1.0, rough: 0.92, macro: 0.7 },
  rock: { map: 'concrete', size: 4.2, normal: 1.5, rough: 0.96, macro: 0.9 },
  cloth: { map: 'vinyl', size: 0.5, normal: 0.8, rough: 0.95, macro: 0.4 },
  bark: { map: 'planks', size: 0.9, normal: 1.2, rough: 0.96, macro: 0.6 },
  facade: { map: 'facade', size: 18, normal: 0.6, rough: 0.35, metal: 0.2, macro: 0.2, glow: 1.5 },
  rubber: { map: 'concrete', size: 1.2, normal: 0.3, rough: 0.9, macro: 0.3 }
};

// These grounds had painted vertex colours that darkened the new textures.
const PLAIN = /^(base\.(grass|ghostSand|sand)|roof\.turf|castle\.(cobble|hill)|fun\.concrete|beach\.ground)$/;

// "<set>.<material>" -> [surface, tint]. First match wins.
const RULES = [
  [/^base\.grass$/, 'turf', 0x9cc06c], [/^base\.lawn$/, 'turf', 0x86a35f], [/^castle\.hill$/, 'turf', 0x67765a],
  [/^roof\.(city|cityWarm|cityBlue|cityDark|cityFar|cityFarWarm|cityFarBlue)$/, 'facade', 0xffffff],
  [/^roof\.(road|cityGround|freeway)$/, 'asphalt', 0x4a4a52], [/^roof\.(sidewalk|roadLight)$/, 'concrete', 0x6f6f7a],
  [/^base\.(turfLight|turfDark)$/, 'keep'],
  [/^base\.(ghostSand|sand)$/, 'sand', 0xd2ab78],
  [/^base\.(dirt|dustPatch|ghostDirt|ghostCrack|pebble)$/, 'dirt'],
  [/^base\.asphalt$/, 'asphalt', 0x5a5a5c],
  [/^base\.ghostWallGrey$/, 'plaster', 0xa79c89],
  [/^base\.ghostWallWhite$/, 'planks', 0xd9cdb2],
  [/^base\.ghostWallBrown$/, 'planks', 0x9a6c43],
  [/^base\.(ghostWood|wood)$/, 'planks', 0x94683f],
  [/^base\.woodDark$/, 'planks', 0x6e4a2c],
  [/^base\.(concreteDark)$/, 'concrete', 0x8b877e],
  [/^base\.(concrete)$/, 'concrete', 0xbab6ac],
  [/^base\.lightGrey$/, 'painted', 0xc4c7c8],
  [/^base\.(rust|carBody)$/, 'rust', 0x8f9a96],
  [/^base\.(rustDark|containerRust)$/, 'rust', 0x75604f],
  [/^base\.containerGreen$/, 'corrugated', 0x5d7d5c],
  [/^base\.(darkGrey|black)$/, 'metal', 0x34383d],
  [/^base\.(grey|fence|ghostMetal)$/, 'metal', 0x8d9194],
  [/^base\.(rubber|foam)$/, 'rubber', 0x1d1e20],
  [/^base\.(vinylRed|vinylRedLight)$/, 'vinyl', 0xd2161c],
  [/^base\.vinylRedSide$/, 'vinyl', 0x9a1116],
  [/^base\.vinylBlue$/, 'vinyl', 0x1c5fd6],
  [/^base\.white$/, 'vinyl', 0xeef0ee],
  [/^base\.yellow$/, 'vinyl', 0xf0b92c],
  [/^base\.(vinylDark|vinylSeam)$/, 'vinyl', 0x24272c],
  [/^base\.(bannerRed|bannerBlue|flagRed|flagBlue)$/, 'cloth'],
  [/^fun\.concrete$/, 'turf', 0xa3ac66],
  [/^fun\.(crack|redPath|bluePath|yellowPath)$/, 'keep'],
  [/^fun\.(metal|silver)$/, 'metal', 0x9aa3a8],
  [/^fun\.darkMetal$/, 'metal', 0x3b4248],
  [/^fun\.gold$/, 'metal', 0xd2a441],
  [/^fun\.wood$/, 'planks', 0x8f6a48],
  [/^fun\.redStand$/, 'planks', 0xb3262d], [/^fun\.yellowStand$/, 'planks', 0xd9a433],
  [/^fun\.blueStand$/, 'planks', 0x2c6aa8], [/^fun\.greenStand$/, 'planks', 0x3b8a55],
  [/^fun\.fadedRed$/, 'planks', 0xbf4a48], [/^fun\.fadedBlue$/, 'planks', 0x4b80a8],
  [/^fun\.fadedYellow$/, 'planks', 0xd9bb62], [/^fun\.fadedGreen$/, 'planks', 0x6a9c74],
  [/^fun\.fadedPink$/, 'planks', 0xc27a8a], [/^fun\.fadedPurple$/, 'planks', 0x7d6a9c],
  [/^fun\.orange$/, 'planks', 0xc46e30], [/^fun\.white$/, 'planks', 0xe4ddcf], [/^fun\.black$/, 'planks', 0x232327],
  [/^castle\.stone$/, 'stone', 0x9b9b98], [/^castle\.cobble$/, 'cobble', 0xb4b0a8],
  [/^castle\.forestFloor$/, 'dirt', 0x55593c], [/^castle\.wood$/, 'planks', 0x8a5f3b],
  [/^castle\.trunk$/, 'bark', 0x5d4632],
  [/^beach\.ground$/, 'sand', 0xe2cba2], [/^beach\.sand$/, 'sand', 0xe2cba2],
  [/^beach\.stucco$/, 'plaster', 0xf0ece4], [/^beach\.(cream|stone)$/, 'plaster', 0xe2d8c6],
  [/^beach\.(charcoal|darkWall)$/, 'plaster', 0x3a3c40], [/^beach\.concrete$/, 'tile', 0xc9c5bd],
  [/^beach\.marble$/, 'tile', 0xf0eeea], [/^beach\.tile$/, 'tile', 0xe3dccf],
  [/^beach\.(wood|oakLight)$/, 'deck', 0xb98c5e], [/^beach\.(walnut|teak)$/, 'deck', 0x855a38], [/^beach\.darkWood$/, 'deck', 0x4f3626],
  [/^beach\.lawn$/, 'turf', 0x86a358], [/^beach\.(hedge|oliveGreen)$/, 'turf', 0x4f7339],
  [/^beach\.cliff$/, 'rock', 0xa89a88], [/^beach\.darkSteel$/, 'metal', 0x2c2f33], [/^beach\.steel$/, 'metal', 0xc3c8cc],
  [/^beach\.(brass|brass2)$/, 'metal', 0xc8a251], [/^beach\.terracotta$/, 'plaster', 0xb8694a],
  [/^beach\.fabric/, 'cloth'], [/^beach\.suburbWall$/, 'plaster', 0xe2d6c2], [/^beach\.suburbRoof$/, 'shingle', 0x8a5138],
  [/^roof\.turf$/, 'deck', 0xb09a86], [/^roof\.(joint|drain)$/, 'metal', 0x3a3b42],
  [/^roof\.(steel|neonFrame|duct|satellite)$/, 'metal', 0xb4b8c4], [/^roof\.(hvac)$/, 'metal', 0xa9adb8], [/^roof\.(hvacDark|waterLegs)$/, 'metal', 0x666a78],
  [/^roof\.rust$/, 'rust', 0x9a8478], [/^roof\.waterWood$/, 'planks', 0xa0713f],
  [/^roof\.(generator|yellow|warning)$/, 'painted', 0xd9a520], [/^roof\.accessDoor$/, 'painted', 0x8f969c],
  [/^roof\.concrete$/, 'concrete', 0x9a9aa2], [/^roof\.planter$/, 'planks', 0x7a5c40], [/^roof\.hedge$/, 'turf', 0x4b7a3c], [/^roof\.whitePaint$/, 'painted', 0xd8d5c7],
  [/^kit\.vinyl_team/, 'vinyl'], [/^kit\.([a-z]+)/, 'kit']
];

const G = {
  uMacro: { value: null }, uAO: { value: null }, uAOBox: { value: new THREE.Vector4(-30, -20, 1 / 60, 1 / 40) }, uTime: { value: 0 }
};

function patchSurface(mat, macro, walls) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMacro: G.uMacro, uAO: G.uAO, uAOBox: G.uAOBox });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 wpS = vec4(transformed, 1.0); vec3 wnS = objectNormal;
        #ifdef USE_INSTANCING
          wpS = instanceMatrix * wpS; wnS = mat3(instanceMatrix) * wnS;
        #endif
        vWP = (modelMatrix * wpS).xyz; vWN = normalize(mat3(modelMatrix) * wnS);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; uniform sampler2D uMacro; uniform sampler2D uAO; uniform vec4 uAOBox;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float upS = smoothstep(0.35, 0.8, vWN.y);
        vec2 mpS = mix(vec2(vWP.x + vWP.z, vWP.y * 1.4), vWP.xz, upS);
        vec3 mcS = texture2D(uMacro, mpS * 0.043).rgb; vec3 mdS = texture2D(uMacro, mpS * 0.0113 + 0.37).rgb;
        float varS = (mcS.r - 0.5) * 0.75 + (mdS.g - 0.5) * 0.7;
        diffuseColor.rgb *= 1.0 + varS * ${macro.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 1.0, 0.9), (mdS.b - 0.4) * ${macro.toFixed(2)});
        float wallS = (1.0 - upS) * (1.0 - smoothstep(0.0, 1.15, vWP.y)) * step(-0.4, vWP.y);
        diffuseColor.rgb *= 1.0 - 0.42 * wallS * (0.6 + mcS.g * 0.8);
        if (upS > 0.5 && vWP.y < 0.14 && vWP.y > -0.4) {
          vec2 aoU = (vWP.xz - uAOBox.xy) * uAOBox.zw;
          if (aoU.x > 0.0 && aoU.x < 1.0 && aoU.y > 0.0 && aoU.y < 1.0) diffuseColor.rgb *= 1.0 - 0.62 * texture2D(uAO, aoU).r;
        }`);
    // windows only on the sides of a building, never on its roof
    if (walls) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= 1.0 - upS; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.05, 0.07), upS);');
  };
  mat.customProgramCacheKey = () => 'surface' + macro.toFixed(2) + !!walls;
}

function patchFoliage(mat, sway) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = G.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 fo = instanceMatrix[3].xyz;
        #else
          vec3 fo = vec3(0.0);
        #endif
        float fw = ${sway.toFixed(3)} * max(0.0, position.y) ;
        transformed.x += sin(uTime * 1.3 + fo.x + position.y * 0.7 + position.z) * fw;
        transformed.z += cos(uTime * 1.05 + fo.z + position.y * 0.6 + position.x) * fw;`);
    // light both sides of a leaf card like the outside of the crown
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  mat.customProgramCacheKey = () => 'foliage' + sway;
}

// A night office wall, 18 m square: floors, window bays, and which lights are on.
function facadeTextures(aniso) {
  const N = 1024, make = () => { const cv = document.createElement('canvas'); cv.width = cv.height = N; return [cv, cv.getContext('2d')]; };
  const [a, A] = make(), [e, E] = make(), [n, B] = make(); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  A.fillStyle = '#3c3e4c'; A.fillRect(0, 0, N, N); E.fillStyle = '#000'; E.fillRect(0, 0, N, N); B.fillStyle = 'rgb(128,128,255)'; B.fillRect(0, 0, N, N);
  const FL = 6, BAY = 12, h = N / FL, w = N / BAY, lit = ['#ffd9a0', '#ffe9c8', '#ffc57a', '#cfe0ff'];
  for (let f = 0; f < FL; f++) {
    A.fillStyle = '#50526300'; A.fillStyle = '#4b4d5e'; A.fillRect(0, f * h, N, h * 0.2); A.fillStyle = '#23242e'; A.fillRect(0, f * h + h * 0.2, N, 4);
    let run = 0, on = false, tone = lit[0], gain = 1;
    for (let b = 0; b < BAY; b++) {
      if (run-- <= 0) { on = r() < 0.36; run = Math.floor(r() * 3); tone = lit[Math.floor(r() * lit.length)]; gain = 0.35 + r() * 0.65; }
      const x = b * w + 7, y = f * h + h * 0.24, ww = w - 14, hh = h * 0.7;
      const g = A.createLinearGradient(0, y, 0, y + hh); g.addColorStop(0, '#20263a'); g.addColorStop(1, '#141724'); A.fillStyle = g; A.fillRect(x, y, ww, hh);
      if (on) {
        E.globalAlpha = gain; const k = E.createLinearGradient(0, y, 0, y + hh); k.addColorStop(0, tone); k.addColorStop(0.55, tone); k.addColorStop(1, '#3a2c1c'); E.fillStyle = k; E.fillRect(x, y, ww, hh);
        E.globalAlpha = 1; E.fillStyle = '#0a0806'; if (r() < 0.5) E.fillRect(x + ww * r() * 0.6, y + hh * 0.62, ww * 0.35, hh * 0.38); if (r() < 0.4) E.fillRect(x, y, ww, hh * (0.15 + r() * 0.4));
      }
      E.fillStyle = '#000'; E.fillRect(x + ww / 2 - 2, y, 4, hh); A.fillStyle = '#2c2e3b'; A.fillRect(x + ww / 2 - 2, y, 4, hh);
      B.fillStyle = 'rgb(200,128,220)'; B.fillRect(x, y, 4, hh); B.fillStyle = 'rgb(56,128,220)'; B.fillRect(x + ww - 4, y, 4, hh);
    }
  }
  const t = (cv, srgb) => { const x = new THREE.CanvasTexture(cv); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = aniso; x.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return x; };
  return { facade: t(a, true), facade_glow: t(e, true), facade_n: t(n, false) };
}

export async function createLook({ renderer, scene, quality }) {
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = {};
  const load = (file, srgb) => new Promise((ok) => loader.load(TEX + file + '.webp', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; ok(t);
  }, undefined, () => { console.warn('texture missing', file); ok(null); }));
  const names = [...new Set(Object.values(SURF).map((s) => s.map))].filter((n) => n !== 'facade');
  Object.assign(tex, facadeTextures(aniso));
  await Promise.all([
    ...names.map(async (n) => { [tex[n], tex[n + '_n']] = await Promise.all([load(n, true), load(n + '_n', false)]); }),
    load('macro', false).then((t) => { G.uMacro.value = t; }),
    ...['leaves', 'needles', 'palm'].map(async (n) => { tex[n] = await load(n, true); if (tex[n]) tex[n].wrapS = tex[n].wrapT = THREE.ClampToEdgeWrapping; })
  ]);
  renderer.toneMapping = THREE.CustomToneMapping;

  /* ---- sky ---- */
  const skyU = {
    top: { value: c(0) }, mid: { value: c(0) }, low: { value: c(0) }, sunDir: { value: new V(0, 1, 0) }, sunCol: { value: c(0) }, cloud: { value: 0 },
    stars: { value: 0 }, ridge: { value: c(0) }, ridgeH: { value: 0 }, uMacro: G.uMacro, uTime: G.uTime, forEnv: { value: 0 }, ground: { value: c(0) }
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `
      varying vec3 d; uniform vec3 top, mid, low, sunDir, sunCol, ridge, ground; uniform float cloud, stars, ridgeH, uTime, forEnv; uniform sampler2D uMacro;
      float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(d); float y = n.y;
        vec3 col = mix(low, mid, smoothstep(-0.02, 0.2, y)); col = mix(col, top, smoothstep(0.12, 0.78, y));
        float s = max(dot(n, sunDir), 0.0);
        col += sunCol * (pow(s, 6.0) * 0.12 + pow(s, 60.0) * 0.28) * (1.0 - stars * 0.6);
        if (stars > 0.0 && y > 0.05) { vec3 g = floor(n * 260.0); float h = h1(g); col += vec3(smoothstep(0.9975, 1.0, h)) * stars * smoothstep(0.05, 0.4, y) * 0.9; }
        col += sunCol * (smoothstep(0.99972, 0.99988, s) * 3.0 + pow(s, 1400.0) * 0.7) * (1.0 - forEnv) * mix(1.0, 0.36, stars);
        if (y > 0.015 && cloud > 0.0) {
          vec2 uv = n.xz / (y + 0.16) * 0.085; vec2 w = vec2(uTime * 0.0011, uTime * 0.0006);
          float a = texture2D(uMacro, uv + w).r * 0.6 + texture2D(uMacro, uv * 2.7 - w * 1.4).g * 0.28 + texture2D(uMacro, uv * 7.1 + w).r * 0.12;
          float b = texture2D(uMacro, uv + w + sunDir.xz * 0.012).r * 0.6 + texture2D(uMacro, uv * 2.7 - w * 1.4 + sunDir.xz * 0.02).g * 0.28 + 0.06;
          float cv = smoothstep(1.0 - cloud - 0.02, 1.0 - cloud + 0.2, a) * smoothstep(0.015, 0.16, y);
          float lit = clamp(0.62 + (a - b) * 3.4, 0.0, 1.0);
          vec3 cc = mix(mix(mid, top, 0.35) * 0.82, mix(vec3(1.0), sunCol, 0.35) * mix(1.12, 0.62, stars), lit);
          cc += sunCol * pow(s, 10.0) * 0.35;
          col = mix(col, cc, cv * 0.92);
        }
        if (ridgeH > 0.0) {
          float az = atan(n.z, n.x) / 6.28318;
          float r2 = ridgeH * (0.35 + texture2D(uMacro, vec2(az * 3.0, 0.13)).r * 1.15 + texture2D(uMacro, vec2(az * 11.0, 0.63)).r * 0.16);
          float r1 = ridgeH * (0.1 + texture2D(uMacro, vec2(az * 4.0 + 0.4, 0.41)).r * 0.75 + texture2D(uMacro, vec2(az * 17.0, 0.23)).r * 0.1);
          float e = 0.0016;
          col = mix(col, mix(ridge, low, 0.55), smoothstep(r2 + e, r2 - e, y));
          col = mix(col, mix(ridge, low, 0.2), smoothstep(r1 + e, r1 - e, y));
          col = mix(col, low, smoothstep(0.03, -0.01, y) * 0.75);
        }
        if (forEnv > 0.5) col = mix(col, ground, smoothstep(0.02, -0.12, y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), skyMat);
  sky.renderOrder = -1000; sky.frustumCulled = false; sky.name = 'sky'; sky.raycast = () => {};
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true; sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.4;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  // Point lights are pooled: the scene always has the same number, moved to the nearest lamps.
  const pool = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); l.userData.slot = null; return l; });
  [sun, hemi, ...pool].forEach((l) => l.layers.enableAll());
  sun.target.layers.enableAll();
  scene.add(sky, sun, sun.target, hemi, ...pool);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null; let lamps = [];

  function setAtmosphere(map) {
    const a = ATMOSPHERE[map.ambient] || ATMOSPHERE.speedball;
    const dir = new V(...a.sun).normalize();
    skyU.top.value = c(a.top); skyU.mid.value = c(a.mid); skyU.low.value = c(a.low); skyU.sunDir.value = dir; skyU.sunCol.value = c(a.sunColor);
    skyU.cloud.value = a.cloud; skyU.stars.value = a.stars || 0; skyU.ridge.value = c(a.ridge); skyU.ridgeH.value = a.ridgeH; skyU.ground.value = c(a.ground);
    scene.background = null;
    scene.fog = new THREE.Fog(c(a.low).lerp(c(a.mid), 0.35), a.fog[0], a.fog[1]);
    renderer.toneMappingExposure = a.exposure;
    sun.color.set(a.sunColor); sun.intensity = a.sunPower; sun.position.copy(dir).multiplyScalar(90);
    hemi.color.set(a.sky); hemi.groundColor.set(a.ground); hemi.intensity = a.hemi;
    const b = map.bounds || { halfX: 30, halfZ: 20 };
    fitShadow(dir, b);
    const es = new THREE.Scene(); const em = sky.clone(); em.material = skyMat; es.add(em);
    skyU.forEnv.value = 1; const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(es, 0.03); skyU.forEnv.value = 0; renderer.toneMapping = tm;
    scene.environment = envRT.texture;
    lamps = map.lamps || [];
    pool.forEach((l) => { l.intensity = 0; l.userData.slot = null; });
    if (map.ao) { G.uAO.value = map.ao.tex; G.uAOBox.value.copy(map.ao.box); }
  }

  function fitShadow(dir, b) {
    // Tight box around the arena, seen from the sun.
    const cam = sun.shadow.camera; const m = new THREE.Matrix4().lookAt(dir, new V(), new V(0, 1, 0)).invert(); const p = new V();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const x of [-b.halfX - 3, b.halfX + 3]) for (const y of [0, 6]) for (const z of [-b.halfZ - 3, b.halfZ + 3]) { p.set(x, y, z).applyMatrix4(m); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    cam.left = x0; cam.right = x1; cam.bottom = y0; cam.top = y1; cam.near = 10; cam.far = 180; cam.updateProjectionMatrix();
    setShadowSize(quality.shadow || 2048);
  }
  function setShadowSize(size) {
    renderer.shadowMap.enabled = size > 0; sun.castShadow = size > 0;
    if (size > 0) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.needsUpdate = true;
  }

  function update(dt, camPos) {
    G.uTime.value += dt;
    if (!lamps.length) return;
    // Give each pooled light to one of the nearest lamps, fading so nothing pops.
    const near = lamps.map((l) => ({ l, d: l.pos.distanceToSquared(camPos) })).sort((a, b) => a.d - b.d).slice(0, pool.length).map((o) => o.l);
    for (const p of pool) {
      const keep = near.includes(p.userData.slot);
      if (!keep) {
        p.intensity = Math.max(0, p.intensity - dt * 30);
        if (p.intensity <= 0.01) { const next = near.find((n) => !pool.some((q) => q.userData.slot === n)); p.userData.slot = next || null; if (next) { p.position.copy(next.pos); p.color.copy(next.color); p.distance = next.distance; } }
      } else {
        const l = p.userData.slot; const f = l.flicker ? 0.86 + 0.14 * Math.sin(G.uTime.value * 11 + l.pos.x) * Math.sin(G.uTime.value * 7.3 + l.pos.z) : 1;
        p.intensity += (l.power * f - p.intensity) * Math.min(1, dt * 8);
      }
    }
  }

  /* ---- materials ---- */
  const cache = new Map();
  const keepNames = /(glass|Glass|water|Water|ocean|flame|glow|Glow|lamp|sign|neon|emissive|invisible|haze|Haze|hills|cloud|godRay|lensFlare|netting|dustMote|marking|lane|crosswalk|city(?!Ground))/;
  function surfaceKind(mat) {
    const n = mat.name || '';
    for (const r of RULES) { const m = r[0].exec(n); if (m) return r[1] === 'kit' ? [m[1], null] : [r[1], r[2]]; }
    if (keepNames.test(n)) return ['keep'];
    if (mat.transparent || mat.isShaderMaterial || (mat.emissiveIntensity > 0.3 && mat.emissive && mat.emissive.getHex())) return ['keep'];
    if (!mat.isMeshStandardMaterial) return ['keep'];
    if (mat.map) return ['keep'];
    return [mat.metalness > 0.4 ? 'metal' : mat.roughness > 0.85 ? 'plaster' : 'painted', null];
  }
  // One white material per kind of surface for the merged map. The colour goes into the mesh instead,
  // so a red box and a blue box of the same stuff are one draw call.
  const sharedMats = new Map();
  function shared(key, make) {
    if (!sharedMats.has(key)) { const b = make(); b.color.set(0xffffff); b.vertexColors = true; b.name = 'batch.' + key; sharedMats.set(key, b); }
    return sharedMats.get(key);
  }
  function surface(mat) {
    if (cache.has(mat)) return cache.get(mat);
    const [kind, tint] = surfaceKind(mat);
    if (PLAIN.test(mat.name)) mat.vertexColors = false;
    let out;
    if (kind === 'keep' || !SURF[kind]) {
      out = { mat, size: 0 };
      if (kind === 'leaves' || kind === 'needles' || kind === 'palm') {
        const f = new THREE.MeshStandardMaterial({ color: mat.color, map: tex[kind], alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.55 });
        patchFoliage(f, kind === 'needles' ? 0.004 : 0.008); f.name = kind; out = { mat: f, size: 0, foliage: true };
        out.batch = shared('leaf' + kind, () => { const b = f.clone(); patchFoliage(b, kind === 'needles' ? 0.004 : 0.008); return b; }); out.color = mat.color;
      } else {
        mat.envMap = null;
        if (mat.isMeshPhysicalMaterial && mat.transmission > 0) { // real transmission redraws the whole scene: far too slow here
          mat.transmission = 0; mat.transparent = true; mat.opacity = Math.min(mat.opacity, /pool/i.test(mat.name) ? 0.82 : 0.26); mat.depthWrite = false;
        }
        if (mat.isMeshPhysicalMaterial) mat.clearcoat = 0;
      }
    } else {
      const s = SURF[kind];
      const key = [kind, (tint ?? mat.color.getHex()), mat.vertexColors, mat.side, mat.transparent ? mat.opacity : 1].join();
      const m = cache.get(key) || new THREE.MeshStandardMaterial({
        color: tint ?? mat.color, map: tex[s.map], normalMap: tex[s.map + '_n'], normalScale: new THREE.Vector2(s.normal, s.normal),
        roughness: s.rough, metalness: s.metal || 0, ...(s.glow ? { emissive: 0xffffff, emissiveMap: tex.facade_glow, emissiveIntensity: s.glow } : {}), envMapIntensity: s.env || 0.7, vertexColors: mat.vertexColors, side: mat.side,
        transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite
      });
      if (!cache.has(key)) { m.name = mat.name || kind; patchSurface(m, s.macro, !!s.glow); cache.set(key, m); }
      out = { mat: m, size: s.size, kind };
      if (!mat.transparent) { out.batch = shared([kind, mat.side].join(), () => { const b = m.clone(); patchSurface(b, s.macro, !!s.glow); return b; }); out.color = m.color; }
    }
    cache.set(mat, out);
    return out;
  }

  return { tex, sky, sun, hemi, setAtmosphere, setShadowSize, update, surface, uniforms: G, bake: (map) => bake(map, surface) };
}

/* ----------------------------------------------------------------- baking -- */
const _m = new THREE.Matrix4(); const _n = new THREE.Matrix3(); const _q = new THREE.Quaternion(); const _s = new V(); const _p = new V(); const _t = new V();

const WHITE = new THREE.Color(1, 1, 1);

class Bucket {
  constructor(mat) { this.mat = mat; this.pos = []; this.nor = []; this.uv = []; this.col = mat.vertexColors ? [] : null; this.idx = []; this.n = 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); return g;
  }
}

// A box with small rounded edges that stay the same size however long the box is.
const FACES = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
function bevelBox(sx, sy, sz, b) {
  const h = [sx / 2, sy / 2, sz / 2], pos = [], nor = [], idx = [], at = {};
  for (let f = 0; f < 3; f++) for (const d of [1, -1]) {
    const [a, u, v] = FACES[f];
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const p = [0, 0, 0]; p[a] = d * h[a]; p[u] = i * (h[u] - b); p[v] = j * (h[v] - b);
      const n = [0, 0, 0]; n[a] = d; at[[a, d, u, i, v, j]] = pos.length / 3; pos.push(...p); nor.push(...n);
    }
    const q = pos.length / 3 - 4; idx.push(...(d > 0 ? [q, q + 2, q + 1, q + 1, q + 2, q + 3] : [q, q + 1, q + 2, q + 1, q + 3, q + 2]));
  }
  const id = (axis, s) => { const [a, u, v] = FACES[axis]; return at[[a, s[a], u, s[u], v, s[v]]]; };
  const quad = (a, b2, c2, d2, out) => { // wind to face outwards
    const A = pos.slice(a * 3, a * 3 + 3), B = pos.slice(b2 * 3, b2 * 3 + 3), C = pos.slice(c2 * 3, c2 * 3 + 3);
    const e = B.map((k, i) => k - A[i]), f = C.map((k, i) => k - A[i]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const ok = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0;
    if (d2 === undefined) idx.push(...(ok ? [a, b2, c2] : [a, c2, b2])); else idx.push(...(ok ? [a, b2, c2, b2, d2, c2] : [a, c2, b2, b2, c2, d2]));
  };
  for (let e = 0; e < 3; e++) { const p = (e + 1) % 3, r = (e + 2) % 3;
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const s0 = []; s0[p] = i; s0[r] = j; const s1 = s0.slice(); s0[e] = -1; s1[e] = 1; const o = [0, 0, 0]; o[p] = i; o[r] = j; quad(id(p, s0), id(p, s1), id(r, s0), id(r, s1), o); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; quad(id(0, s), id(1, s), id(2, s), undefined, s); }
  return { pos, nor, idx };
}

function addToBucket(bk, mesh, rel, surf) {
  const g = mesh.geometry; rel.decompose(_p, _q, _s);
  const flip = rel.determinant() < 0; const base = bk.n;
  const isBox = g.userData.unitBox && surf.size > 0;
  let P, N, I, U = null, C = null, sx = _s.x, sy = _s.y, sz = _s.z;
  if (isBox) {
    const small = Math.min(Math.abs(sx), Math.abs(sy), Math.abs(sz));
    const far = Math.hypot(_p.x, _p.z) > 75;
    const b = bevelBox(Math.abs(sx), Math.abs(sy), Math.abs(sz), small < 0.05 || far ? small * 0.02 : Math.min(0.03, small * 0.16));
    P = b.pos; N = b.nor; I = b.idx; sx = sy = sz = 1;
  } else { P = g.attributes.position.array; N = g.attributes.normal ? g.attributes.normal.array : null; I = g.index ? g.index.array : null; U = g.attributes.uv ? g.attributes.uv.array : null; C = g.attributes.color ? g.attributes.color : null; }
  const count = P.length / 3; const inv = _q.clone().invert(); const cen = _p.clone().applyQuaternion(inv);
  const cyl = g.type === 'CylinderGeometry' && surf.size > 0 && U;
  const circ = cyl ? Math.max(1, Math.round(Math.PI * 2 * Math.max(Math.abs(g.parameters.radiusTop * sx), Math.abs(g.parameters.radiusBottom * sx)) / surf.size)) : 1;
  const nx = 1 / (sx || 1), ny = 1 / (sy || 1), nz = 1 / (sz || 1);
  const map = mesh.material.map; const rep = !surf.size && map && !surf.foliage ? null : null;
  for (let i = 0; i < count; i++) {
    const lx = P[i * 3] * sx, ly = P[i * 3 + 1] * sy, lz = P[i * 3 + 2] * sz;
    let ax = N ? N[i * 3] * nx : 0, ay = N ? N[i * 3 + 1] * ny : 1, az = N ? N[i * 3 + 2] * nz : 0;
    const il = 1 / (Math.hypot(ax, ay, az) || 1); ax *= il; ay *= il; az *= il;
    _t.set(lx, ly, lz).applyQuaternion(_q).add(_p); bk.pos.push(_t.x, _t.y, _t.z);
    _t.set(ax, ay, az).applyQuaternion(_q); bk.nor.push(_t.x, _t.y, _t.z);
    if (surf.size > 0) {
      const k = 1 / surf.size; const X = Math.abs(ax), Y = Math.abs(ay), Z = Math.abs(az); let u, v;
      if (cyl && Y < 0.7) { u = U[i * 2] * circ; v = (ly + cen.y) * k; }
      else if (Y >= X && Y >= Z) { u = (lx + cen.x) * k; v = -(lz + cen.z) * k; }
      else if (X >= Z) { u = -(lz + cen.z) * Math.sign(ax) * k; v = (ly + cen.y) * k; }
      else { u = (lx + cen.x) * Math.sign(az) * k; v = (ly + cen.y) * k; }
      bk.uv.push(u, v);
    } else bk.uv.push(U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0);
    if (bk.col) { const k = surf.batch ? surf.color : WHITE; if (C && mesh.material.vertexColors) bk.col.push(C.getX(i) * k.r, C.getY(i) * k.g, C.getZ(i) * k.b); else bk.col.push(k.r, k.g, k.b); }
  }
  const tri = I ? I.length : count;
  for (let i = 0; i < tri; i += 3) { const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, d = I ? I[i + 2] : i + 2; if (flip) bk.idx.push(base + a, base + d, base + b); else bk.idx.push(base + a, base + b, base + d); }
  bk.n += count;
}

// Curved shapes that share a material but use box projection need flat texture seams split;
// that is only visible on very large smooth props, so it is not worth the vertices here.

export function bake(map, surface) {
  const src = map.group; src.updateMatrixWorld(true);
  const out = new THREE.Group(); out.name = 'map';
  const lamps = []; const moving = new Set(map.moving || []);
  if (map.carousel) moving.add(map.carousel.group);
  (map.castleTorches || []).forEach((o) => { o.userData.flame = true; moving.add(o); });
  (map.beachWater || []).forEach((o) => moving.add(o));
  const attach = [];
  // Old cone mountains and the discs under them: the sky draws the skyline now.
  const skyline = (o) => { const e = o.matrixWorld.elements; return /^(Cone|Cylinder)Geometry$/.test(o.geometry.type) && !o.userData.kit && Math.hypot(e[12], e[14]) > 80 && (o.geometry.type === 'ConeGeometry' || (o.geometry.parameters.radiusTop || 0) > 8); };
  const collect = (root, inv, buckets, top) => {
    const walk = (o) => {
      if (o !== root && moving.has(o)) { attach.push(o); return; }
      if (o.isLight) {
        if (o.isPointLight) { const p = new V().setFromMatrixPosition(o.matrixWorld); lamps.push({ pos: p, color: o.color.clone(), power: Math.min(26, 5 + o.intensity * 9), distance: Math.min(16, o.distance || 12), flicker: map.ambient === 'castle' || o.userData.flicker }); }
        return;
      }
      if (o.isInstancedMesh || o.isPoints || o.isSprite || o.isLine || o.isSkinnedMesh) { attach.push(o); return; }
      if (o.isMesh && !o.userData.replaced && !skyline(o) && o.geometry && !Array.isArray(o.material) && o.material.visible !== false && !(o.material.transparent && o.material.opacity === 0)) {
        if (o.material.isShaderMaterial) { attach.push(o); return; }
        const sf = surface(o.material); const shadow = o.castShadow && !sf.mat.transparent; const use = sf.batch || sf.mat;
        const key = use.uuid + (shadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + (sf.mat.transparent ? o.renderOrder : '');
        let b = buckets.get(key); if (!b) { b = new Bucket(use); b.cast = shadow; b.receive = o.receiveShadow; b.order = o.renderOrder; buckets.set(key, b); }
        _m.multiplyMatrices(inv, o.matrixWorld); addToBucket(b, o, _m, sf);
      }
      for (const ch of o.children) walk(ch);
    };
    walk(root);
  };
  const emit = (buckets, parent) => buckets.forEach((b) => {
    if (!b.n) return; const m = new THREE.Mesh(b.build(), b.mat); m.castShadow = b.cast; m.receiveShadow = b.receive; m.renderOrder = b.order;
    m.raycast = () => {}; m.userData.batch = true; if (parent === out) { m.matrixAutoUpdate = false; } parent.add(m);
  });
  const main = new Map(); collect(src, new THREE.Matrix4(), main, true); emit(main, out);
  const later = attach.splice(0);
  later.forEach((o) => {
    if (!moving.has(o) || o.isMesh) { o.traverse((k) => { if (k.isMesh && k.material && !Array.isArray(k.material)) { const sf = surface(k.material); if (sf.mat !== k.material) k.material = sf.mat; } }); out.attach(o); return; }
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(); const bs = new Map(); collect(o, inv, bs, false);
    o.traverse((k) => { if (k.isMesh) k.visible = false; }); out.attach(o); emit(bs, o);
  });
  map.source = src; map.group = out; map.lamps = lamps; map.ao = groundShade(map);
  (map.colliders || []).forEach((k) => { let o = k.mesh, m = false; while (o) { if (moving.has(o)) m = true; o = o.parent; } k.fixed = !m; });
  return map;
}

// Soft contact shade where cover meets the ground, drawn from the collision shapes.
function groundShade(map) {
  const b = map.bounds || { halfX: 30, halfZ: 20 }; const W = 512, H = Math.round(W * b.halfZ / b.halfX);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); const k = W / (b.halfX * 2);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff';
  (map.colliders || []).forEach((o) => {
    if (o.y - o.halfY > 0.55 || o.halfY < 0.12) return;
    const x = (o.x + b.halfX) * k, z = (o.z + b.halfZ) * k; g.save();
    if (o.type === 'vcylinder') { g.beginPath(); g.arc(x, z, o.radius * k, 0, 7); g.fill(); }
    else if (o.type === 'capsule') { g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = o.radius * 1.5 * k; g.beginPath(); g.moveTo((o.ax + b.halfX) * k, (o.az + b.halfZ) * k); g.lineTo((o.bx + b.halfX) * k, (o.bz + b.halfZ) * k); g.stroke(); }
    else { g.translate(x, z); g.rotate(-(o.yaw || 0)); g.fillRect(-o.halfX * k, -o.halfZ * k, o.halfX * 2 * k, o.halfZ * 2 * k); }
    g.restore();
  });
  const d = g.getImageData(0, 0, W, H).data; let a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
  const blur = (r) => { for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(a.length); for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x < W; x++) { if (x + r < W) s += a[y * W + x + r]; if (x - r - 1 >= 0) s -= a[y * W + x - r - 1]; if (x >= 0) o[y * W + x] = s / (2 * r + 1); } }
    const q = new Float32Array(a.length); for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H; y++) { if (y + r < H) s += o[(y + r) * W + x]; if (y - r - 1 >= 0) s -= o[(y - r - 1) * W + x]; if (y >= 0) q[y * W + x] = s / (2 * r + 1); } } a = q; } };
  blur(Math.max(2, Math.round(0.35 * k)));
  const px = new Uint8Array(W * H * 4); for (let i = 0; i < a.length; i++) { px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.min(255, a[i] * 255); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { tex: t, box: new THREE.Vector4(-b.halfX, -b.halfZ, 1 / (b.halfX * 2), 1 / (b.halfZ * 2)) };
}
