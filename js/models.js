// Model slots: one data file maps a slot name to a pack model plus its scale.
// The game asks for a slot, never for a file path. A slot with no file, a missing
// file or a failed parse resolves to null and the caller keeps its built-in stand-in.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

const cache = new Map();
let manifest = null;
let basePath = 'assets/models/';
let loader = null;

function normalize(entry) {
  const scale = entry.scale === undefined ? 1 : entry.scale;
  return {
    file: entry.file || '',
    scale: Array.isArray(scale) ? new THREE.Vector3(scale[0], scale[1], scale[2]) : new THREE.Vector3(scale, scale, scale),
    yaw: entry.yaw || 0,
    anchor: entry.anchor || 'feet',
    offset: entry.offset || [0, 0, 0]
  };
}

export async function loadPack(url = 'assets/models.json') {
  manifest = null;
  cache.clear();
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('manifest ' + res.status);
    const json = await res.json();
    manifest = json;
    basePath = json.basePath || basePath;
    if (!loader) loader = new GLTFLoader();
    return json;
  } catch (e) {
    console.warn('model pack not loaded, using stand-ins:', e && e.message);
    manifest = null;
    return null;
  }
}

export function hasSlot(slot) {
  if (!manifest || !manifest.slots || !manifest.slots[slot]) return false;
  return !!manifest.slots[slot].file;
}

export function spec(slot) {
  if (!manifest || !manifest.slots || !manifest.slots[slot]) return null;
  return normalize(manifest.slots[slot]);
}

export function model(slot) {
  if (!hasSlot(slot)) return null;
  const hit = cache.get(slot);
  return hit && hit.scene ? hit.scene : null;
}

export function loadSlot(slot) {
  if (!hasSlot(slot)) return Promise.resolve(null);
  if (cache.has(slot)) return cache.get(slot).ready;
  const s = spec(slot);
  const entry = { ready: null, scene: null, spec: s };
  cache.set(slot, entry);
  entry.ready = new Promise((resolve) => {
    loader.load(basePath + s.file, (gltf) => {
      const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
      if (!root) { resolve(null); return; }
      root.traverse((o) => {
        if (o.isMesh) {
          o.material = o.material && o.material.clone ? o.material.clone() : o.material;
          if (o.material && 'flatShading' in o.material) { o.material.flatShading = true; o.material.needsUpdate = true; }
          o.castShadow = false; o.receiveShadow = false;
        }
      });
      entry.scene = root;
      resolve(root);
    }, undefined, (err) => {
      console.warn('model slot "' + slot + '" failed:', s.file, err && err.message);
      resolve(null);
    });
  });
  return entry.ready;
}

export function loadAll() {
  if (!manifest || !manifest.slots) return Promise.resolve({});
  return Promise.all(Object.keys(manifest.slots).map((k) => loadSlot(k))).then(() => ({
    pack: manifest.pack, license: manifest.license, source: manifest.source,
    loaded: Object.keys(manifest.slots).filter(hasSlot)
  }));
}

// instance of a slot, scaled and anchored, ready to add to a scene
export function instance(slot) {
  const src = model(slot);
  if (!src) return null;
  const s = spec(slot);
  const obj = src.clone(true);
  obj.scale.copy(s.scale);
  obj.rotation.y = s.yaw;
  if (s.anchor === 'feet') {
    const box = new THREE.Box3().setFromObject(obj);
    obj.position.y -= box.min.y;
  }
  obj.position.x += s.offset[0];
  obj.position.y += s.offset[1];
  obj.position.z += s.offset[2];
  return obj;
}

export function info() {
  return manifest ? { pack: manifest.pack, license: manifest.license, source: manifest.source, basePath } : null;
}
