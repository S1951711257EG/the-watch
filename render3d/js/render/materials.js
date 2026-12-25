// The material library.
//
// One profile for the whole game: matte, flat-shaded, vertex colours respected. Pack models
// come in with their own textures and vertex colours; `adopt()` keeps those and puts them on
// the same profile so a Kenney wall and a hand-built roof read as the same material world.
//
// Art direction is data: change `PROFILE`, not the meshes.
import * as THREE from 'three';
import { PALETTE3D, LOOK } from './theme-3d.js';

export const PROFILE = {
  roughness: 0.94,        // matte: no specular hot spots anywhere
  roughnessFloor: 0.72,   // pack models never get shinier than this
  metalness: 0.0,
  envIntensity: 0.0,      // zero shine, per the art direction: no specular, no rim, no gloss
  flatShading: true,
  vertexColors: false     // per-material; enabled when the geometry carries colours
};

export const PALETTE = PALETTE3D;

function standard(params) {
  const m = new THREE.MeshStandardMaterial(Object.assign({
    roughness: PROFILE.roughness,
    metalness: PROFILE.metalness,
    flatShading: PROFILE.flatShading,
    dithering: true
  }, params));
  m.envMapIntensity = PROFILE.envIntensity;
  return m;
}

/**
 * Named materials — but only three programs behind them.
 *
 * The performance lane's measurement is blunt: 128 separate materials took a frame from 8 draw
 * calls to 64, so per-part materials are out. Everything opaque in the world shares ONE material
 * and gets its tone from vertex colours (and from per-instance colour where a pool needs it).
 * Everything that glows shares ONE additive material. The rifle is not an exception: the art
 * direction allows no specular anywhere, so it is the same matte material as the stone.
 */
export function createMaterialLibrary() {
  const lib = new Map();

  const world = standard({
    name: 'world',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0
  });

  const actor = standard({
    name: 'actor',
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0
  });

  // One additive material for every glow. A soft radial falloff, so a fire reads as a hot core
  // with a halo instead of a bright square, and the bloom has something round to smear.
  const glow = new THREE.ShaderMaterial({
    name: 'glow',
    uniforms: { uCore: { value: 0.34 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #else
          vCol = vec3(1.0);
        #endif
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uCore;
      varying vec2 vUv;
      varying vec3 vCol;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float halo = smoothstep(1.0, 0.0, d);
        float core = smoothstep(uCore, 0.0, d);
        float a = halo * halo * 0.55 + core * 0.75;
        if (a <= 0.002) discard;
        gl_FragColor = vec4(vCol, a);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide
  });

  const OPAQUE = ['ground', 'house', 'wood', 'woodDark', 'stone', 'rock', 'foliage', 'roofGold', 'roofSlate', 'cloth', 'skin', 'metal', 'marker'];
  const GLOWS = ['fireGlow', 'emberGlow', 'windowGlow', 'flashGlow', 'torchGlow'];
  OPAQUE.forEach(n => lib.set(n, world));
  GLOWS.forEach(n => lib.set(n, glow));
  lib.set('actor', actor);
  lib.set('world', world);
  lib.set('glow', glow);

  return lib;
}

/**
 * Put a loaded pack model on the house profile: keep its maps and vertex colours, take the
 * matte roughness floor, take the environment intensity, and share materials by name so two
 * instances of the same house do not compile twice.
 */
export function adoptMaterials(root, lib, { envIntensity = PROFILE.envIntensity } = {}) {
  const seen = new Map();
  root.traverse(obj => {
    if (!obj.isMesh && !obj.isSkinnedMesh) return;
    const hasColor = !!(obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color);
    const apply = (m) => {
      const key = m.uuid;
      if (seen.has(key)) { obj.material = seen.get(key); return seen.get(key); }
      if (m.isMeshStandardMaterial) {
        if (hasColor) m.vertexColors = true;
        m.roughness = Math.max(m.roughness ?? 1, PROFILE.roughnessFloor);
        m.metalness = Math.min(m.metalness ?? 0, 0.08);
        m.flatShading = PROFILE.flatShading && !m.normalMap;
        m.envMapIntensity = envIntensity;
        m.dithering = true;
        m.needsUpdate = true;
      }
      seen.set(key, m);
      return m;
    };
    obj.material = Array.isArray(obj.material) ? obj.material.map(apply) : apply(obj.material);
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  return seen.size;
}

/** Share one geometry between every mesh that asks for it, and never dispose it twice. */
export function sharedGeometry(lib, name, factory) {
  if (lib.has(name)) return lib.get(name);
  const g = factory();
  g.computeBoundingSphere();
  lib.set(name, g);
  return g;
}
