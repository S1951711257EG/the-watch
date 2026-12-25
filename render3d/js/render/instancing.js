// Instancing and static merging.
//
// Draw calls are the number that decides whether this runs on a mid-range Android, so
// everything that repeats goes through a pool: one InstancedMesh, one draw call, one shadow
// cast, and a bounding sphere the frustum test can actually use.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export class InstancePool {
  /**
   * @param {THREE.BufferGeometry} geometry
   * @param {THREE.Material} material
   * @param {number} capacity
   */
  constructor(geometry, material, capacity, { name = 'pool', castShadow = true, receiveShadow = true, colors = false } = {}) {
    this.capacity = capacity;
    this.count = 0;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = castShadow;
    this.mesh.receiveShadow = receiveShadow;
    this.mesh.frustumCulled = true;
    this.mesh.count = 0;
    if (colors) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
    this.slots = [];
  }

  /** Add one instance. Returns its index. */
  add({ position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1], color = null } = {}) {
    const i = this.count++;
    if (i >= this.capacity) { this.count = this.capacity; return -1; }
    this.set(i, position, rotation, scale, color);
    return i;
  }

  set(i, position, rotation, scale, color) {
    this._p.set(position[0], position[1], position[2]);
    this._e.set(rotation[0], rotation[1], rotation[2]);
    this._q.setFromEuler(this._e);
    const s = typeof scale === 'number' ? [scale, scale, scale] : scale;
    this._s.set(s[0], s[1], s[2]);
    this._m.compose(this._p, this._q, this._s);
    this.mesh.setMatrixAt(i, this._m);
    if (color !== null && this.mesh.instanceColor) {
      this._c.set(color);
      this.mesh.setColorAt(i, this._c);
      this.mesh.instanceColor.needsUpdate = true;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  setColor(i, color) {
    if (!this.mesh.instanceColor) return;
    this._c.set(color);
    this.mesh.setColorAt(i, this._c);
    this.mesh.instanceColor.needsUpdate = true;
  }

  commit() {
    this.mesh.count = this.count;
    this.mesh.computeBoundingSphere();
  }

  /** The tier ladder calls this: fewer instances, same code path, no rebuild. */
  setVisibleFraction(f) {
    const n = Math.max(1, Math.floor(this.capacity * f));
    this.mesh.count = Math.min(this.count, n);
  }

  dispose() {
    this.mesh.geometry.dispose && this.mesh.dispose && this.mesh.dispose();
  }
}

/** Merge a list of {geometry, matrix, color} into one buffer geometry with vertex colours. */
export function mergeStatic(parts) {
  const geos = [];
  for (const part of parts) {
    let g = part.geometry.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    if (part.color !== undefined && part.color !== null) {
      const c = new THREE.Color(part.color);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    // mergeGeometries needs identical attribute sets
    const keep = ['position', 'normal', 'color', 'uv'];
    for (const key of Object.keys(g.attributes)) if (!keep.includes(key)) g.deleteAttribute(key);
    if (!g.attributes.uv) {
      const n = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    geos.push(g.index ? g : g);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach(g => g.dispose());
  if (merged) { merged.computeBoundingSphere(); merged.computeBoundingBox(); }
  return merged;
}

/** Cheap way to get a matrix out of position/rotation/scale without keeping the object. */
export function matrix(position, rotation, scale) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2]));
  m.compose(new THREE.Vector3(position[0], position[1], position[2]), q,
    new THREE.Vector3(scale[0], scale[1], scale[2]));
  return m;
}
