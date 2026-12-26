// THE WATCH — the world.
//
// Placement is driven by the simulation, not duplicated from it. boot.js hands the world a
// ground mapping (screen fraction -> point on the ground, solved from the settled camera), and
// every house, fire, raider and build site lands exactly where the 2D simulation thinks it is.
// That keeps one source of truth for positions: tap a site and the marker you see is the thing
// you hit.
//
// Draw calls are the budget. Houses, trees, rocks, fence posts, braziers, windows and markers
// are instanced pools: one draw call each. The ground, the watchtower and the watch post are
// merged. Only the raiders are individual, because each one is skinned and animates on its own
// clock.
import * as THREE from 'three';
import { InstancePool, mergeStatic } from './instancing.js';
import { createMaterialLibrary, PALETTE } from './materials.js';
import { EmberSystem, SmokeSystem } from './particles.js';
import { createRaiderTemplate, RaiderActor } from './anim.js';
import { normaliseTown, fallbackTown } from './town-source.js';

// The camera lane fixes the view at 26 px per world unit: 15 x 32 world units of ground on a
// 390-wide phone. Everything below is built at human scale and then scaled by K to sit in that
// window, so a house is ~1.5 units across and a raider ~0.9 units tall. Change K, not the meshes.
const K = 0.55;

function scaled(geo, k = K) { geo.scale(k, k, k); return geo; }

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Rolling ground, flattened around the village so houses do not float or sink. */
export function makeGround(village = { x: 0, z: 0, r: 13 }) {
  return function groundY(x, z) {
    const roll = Math.sin(x * 0.11) * Math.cos(z * 0.09) * 0.8
      + Math.sin(x * 0.27 + 1.7) * 0.3
      + Math.cos(z * 0.19 + 0.4) * 0.26;
    const d = Math.hypot(x - village.x, z - village.z) / Math.max(4, village.r);
    const flat = Math.min(1, Math.max(0, d));
    return roll * flat * flat;
  };
}

// ---------------------------------------------------------------- geometry

function houseGeometry(variant = 0) {
  const w = 2.9 + variant * 0.4;
  const d = 2.4 + variant * 0.22;
  const h = 1.7 + variant * 0.14;
  const parts = [];

  const wall = new THREE.BoxGeometry(w, h, d);
  wall.translate(0, h / 2, 0);
  parts.push({ geometry: wall, color: 0xe2d5b8 });

  // gable roof, a prism wider than the walls so it throws a real eave shadow
  const rw = w * 1.24, rd = d * 1.2, rh = 0.98 + variant * 0.12;
  const roof = new THREE.BufferGeometry();
  roof.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -rw / 2, 0, -rd / 2, rw / 2, 0, -rd / 2, 0, rh, -rd / 2,
    -rw / 2, 0, rd / 2, rw / 2, 0, rd / 2, 0, rh, rd / 2
  ]), 3));
  roof.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]);
  roof.computeVertexNormals();
  roof.translate(0, h, 0);
  parts.push({ geometry: roof, color: 0xe0a435 });

  const door = new THREE.BoxGeometry(0.55, 0.95, 0.14);
  door.translate(0, 0.48, d / 2 + 0.03);
  parts.push({ geometry: door, color: 0x3a2415 });

  const chim = new THREE.BoxGeometry(0.26, 0.75, 0.26);
  chim.translate(w * 0.27, h + 0.5, -d * 0.16);
  parts.push({ geometry: chim, color: 0x7a7066 });

  return scaled(mergeStatic(parts));
}

function coniferGeometry(segments = 7, tiers = 3) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.09, 0.13, 0.7, 5);
  trunk.translate(0, 0.35, 0);
  parts.push({ geometry: trunk, color: 0x2a1c10 });
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const r = 0.8 * (1 - t * 0.55);
    const hh = 1.1 * (1 - t * 0.2);
    const cone = new THREE.ConeGeometry(r, hh, segments);
    cone.translate(0, 0.6 + t * 1.0 + hh / 2 - 0.1, 0);
    parts.push({ geometry: cone, color: i === 0 ? 0x33603c : (i === 1 ? 0x3a6b42 : 0x437849) });
  }
  return scaled(mergeStatic(parts));
}

function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 0);
  g.scale(1, 0.6, 0.9);
  return scaled(mergeStatic([{ geometry: g, color: 0x6e7076 }]));
}

function brazierGeometry() {
  const parts = [];
  const bowl = new THREE.CylinderGeometry(0.34, 0.2, 0.34, 8);
  bowl.translate(0, 0.92, 0);
  parts.push({ geometry: bowl, color: 0x4a4744 });
  const post = new THREE.CylinderGeometry(0.07, 0.1, 0.9, 6);
  post.translate(0, 0.45, 0);
  parts.push({ geometry: post, color: 0x33291f });
  return scaled(mergeStatic(parts));
}

function watchTowerGeometry() {
  const parts = [];
  const legH = 3.2;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.BoxGeometry(0.15, legH, 0.15);
    leg.translate(sx * 0.6, legH / 2, sz * 0.6);
    parts.push({ geometry: leg, color: 0x4a3520 });
  }
  const deck = new THREE.BoxGeometry(1.9, 0.18, 1.9);
  deck.translate(0, legH, 0);
  parts.push({ geometry: deck, color: 0x63482b });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post = new THREE.BoxGeometry(0.11, 0.85, 0.11);
    post.translate(sx * 0.85, legH + 0.42, sz * 0.85);
    parts.push({ geometry: post, color: 0x4a3520 });
  }
  const roof = new THREE.ConeGeometry(1.55, 0.8, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, legH + 1.3, 0);
  parts.push({ geometry: roof, color: 0xa8741f });
  return scaled(mergeStatic(parts));
}

function watchPostGeometry() {
  const parts = [];
  const sill = new THREE.BoxGeometry(7, 0.55, 2.0);
  sill.translate(0, 0.55, 0);
  parts.push({ geometry: sill, color: 0x7b7871 });
  const lip = new THREE.BoxGeometry(7.2, 0.12, 2.2);
  lip.translate(0, 0.85, 0);
  parts.push({ geometry: lip, color: 0x8d8a83 });
  return scaled(mergeStatic(parts));
}

function rifleGeometry() {
  const parts = [];
  const barrel = new THREE.CylinderGeometry(0.045, 0.05, 2.6, 8);
  barrel.rotateX(Math.PI / 2);
  barrel.translate(0, 1.02, -1.0);
  parts.push({ geometry: barrel, color: 0x9aa0a8 });
  const receiver = new THREE.BoxGeometry(0.16, 0.17, 0.85);
  receiver.translate(0, 1.0, 0.55);
  parts.push({ geometry: receiver, color: 0x8b9099 });
  const scope = new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8);
  scope.rotateX(Math.PI / 2);
  scope.translate(0, 1.12, 0.4);
  parts.push({ geometry: scope, color: 0x5d626a });
  const stock = new THREE.BoxGeometry(0.12, 0.2, 1.1);
  stock.translate(0, 0.94, 1.3);
  parts.push({ geometry: stock, color: 0x53381f });
  return scaled(mergeStatic(parts));
}

function siteMarkerGeometry() {
  const parts = [];
  const base = new THREE.CylinderGeometry(0.42, 0.5, 0.22, 8);
  base.translate(0, 0.11, 0);
  parts.push({ geometry: base, color: 0x8a8578 });
  const post = new THREE.BoxGeometry(0.14, 0.9, 0.14);
  post.translate(0, 0.62, 0);
  parts.push({ geometry: post, color: 0x5d5346 });
  return scaled(mergeStatic(parts));
}

// ---------------------------------------------------------------- baked light

// MINIMAL runs one pass with no shadow and no composite, so the light has to be inside the
// geometry: every vertex colour is multiplied by a fixed key term (lit 1.00, side 0.80,
// shadow 0.55, the ratios the art lane set) and the real lights fade out. The lit colours are
// kept alongside so stepping back up a tier restores them exactly, with no rebuild.
const KEY_DIR = { x: -0.62, y: 0.55, z: 0.35 };
const RATIOS = { lit: 1.0, side: 0.80, shadow: 0.55 };

function bakeLight(geometry) {
  const color = geometry.attributes.color;
  const normal = geometry.attributes.normal;
  if (!color || !normal) return;
  if (geometry.userData.colorLit) return;
  const lit = new Float32Array(color.array);
  const baked = new Float32Array(color.array);
  const n = new THREE.Vector3();
  const len = Math.hypot(KEY_DIR.x, KEY_DIR.y, KEY_DIR.z);
  for (let i = 0; i < color.count; i++) {
    n.set(normal.getX(i), normal.getY(i), normal.getZ(i)).normalize();
    const d = (n.x * KEY_DIR.x + n.y * KEY_DIR.y + n.z * KEY_DIR.z) / len;
    // 0 = facing away (shadow), 1 = facing the key (lit)
    const t = Math.max(0, d);
    const k = RATIOS.shadow + (RATIOS.lit - RATIOS.shadow) * t;
    baked[i * 3] = lit[i * 3] * k;
    baked[i * 3 + 1] = lit[i * 3 + 1] * k;
    baked[i * 3 + 2] = lit[i * 3 + 2] * k;
  }
  geometry.userData.colorLit = lit;
  geometry.userData.colorBaked = baked;
}

// ---------------------------------------------------------------- world

export class WatchWorld {
  constructor({ scene, stack, mapPoint } = {}) {
    this.scene = scene;
    this.stack = stack;
    this.mapPoint = mapPoint || ((u, v) => ({ x: (u - 0.5) * 40, z: (v - 0.4) * 40 }));
    this.group = new THREE.Group();
    this.group.name = 'world';
    this.scene.add(this.group);
    this.lib = createMaterialLibrary();
    this.rnd = rng(20261226);
    this.time = 0;
    this.actors = new Map();
    this.pools = [];
    this._m = new THREE.Matrix4();
    this._v = new THREE.Vector3();
    this._scale = new THREE.Vector3();
    this._q = new THREE.Quaternion();

    this._measureMapping();
    this.groundY = makeGround(this.village);
    this._buildGround();
    this._buildTrees();
    this._buildProps();
    this._buildTower();
    this._buildPools();
    this._buildRaiders();
    this._buildParticles();
    this._buildWatchPost();
    this._bakeAll();
  }

  /** Bake the key into vertex colours for the tier that cannot afford a light. */
  _bakeAll() {
    const seen = new Set();
    this.group.traverse(o => {
      const g = o.geometry;
      if (!g || seen.has(g.uuid)) return;
      seen.add(g.uuid);
      bakeLight(g);
    });
  }

  setBaked(on) {
    if (this._baked === on) return;
    this._baked = on;
    const seen = new Set();
    this.group.traverse(o => {
      const g = o.geometry;
      if (!g || seen.has(g.uuid)) return;
      seen.add(g.uuid);
      const src = on ? g.userData.colorBaked : g.userData.colorLit;
      if (!src || !g.attributes.color) return;
      g.attributes.color.array.set(src);
      g.attributes.color.needsUpdate = true;
    });
  }

  material(name) { return this.lib.get(name); }

  // -------------------------------------------------------------- the seam
  //
  // The geometry lane owns what is on the board. Hand it over here and the stack stops placing
  // its own primitives. See js/render/town-source.js for the exact shape.

  /** @param {object} data a town description (see town-source.js) */
  setTown(data) {
    this.town = normaliseTown(data);
    this.usingFallbackTown = false;
    if (this.ground) this._rebuildGroundPath();
    return this.town;
  }

  /** Fetch and apply a town description. A failure keeps the fallback, never a blank board. */
  async loadTown(url) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error('town ' + res.status);
      return this.setTown(await res.json());
    } catch (e) {
      console.warn('[world] town not loaded, keeping the fallback:', e && e.message);
      return this.town;
    }
  }

  /** The loader, so slot models can be drawn instead of primitives. */
  attachAssets(loader) { this.assets = loader; return this; }

  /**
   * Load every model a town description names and build one InstancedMesh per (model, mesh) so a
   * village of the same six house parts is six draw calls, not ninety. Single-mesh parts are the
   * normal case for pack kits; a multi-mesh model falls back to a clone per placement.
   */
  async prepareModels() {
    if (!this.assets || !this.town) return { models: 0, instances: 0, failed: 0 };
    const placements = [];
    const collect = (h) => { if (h && h.model) placements.push(h); };
    this.town.clusters.forEach(c => c.houses.forEach(collect));
    if (this.town.landmark) collect(this.town.landmark);
    this.town.props.forEach(collect);
    if (!placements.length) return { models: 0, instances: 0, failed: 0 };

    const byUrl = new Map();
    for (const p of placements) {
      if (!byUrl.has(p.model)) byUrl.set(p.model, []);
      byUrl.get(p.model).push(p);
    }

    let failed = 0, built = 0;
    this.modelPools = this.modelPools || [];
    if (window.__TOWN_DEBUG) {
      console.log('[town] placements', placements.length,
        placements.map(p => `${p.model.split('/').pop()}@${p.x.toFixed(2)},${p.z.toFixed(2)} yaw${(p.yaw||0).toFixed(2)} s${p.scale}`).join(' | '));
      console.log('[town] town.houseCount', this.town.houseCount,
        'clusters', this.town.clusters.length,
        'in-update', this.town.clusters.reduce((a, c) => a.concat(c.houses), []).length);
    }
    for (const [url, list] of byUrl) {
      let entry = null;
      try {
        entry = await this.assets.load(url);
      } catch (e) {
        failed++;
        console.warn('[world] model failed, keeping the primitive for', url);
        continue;
      }
      // gather the entry's meshes; a single-mesh part becomes one instanced pool
      const meshes = [];
      entry.scene.updateMatrixWorld(true);
      entry.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
      for (const mesh of meshes) {
        const geo = mesh.geometry.clone();
        geo.applyMatrix4(mesh.matrixWorld);
        // Pack parts are authored at their own local origin. Bake the world matrix, then centre
        // the part on its own footprint and stand it on y=0, so a part lands where the town
        // description says instead of wherever its authoring origin happened to be.
        geo.computeBoundingBox();
        const bb = geo.boundingBox;
        geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        const pool = new InstancePool(geo, mesh.material, list.length, {
          name: 'model:' + url.split('/').pop() + ':' + mesh.name,
          castShadow: true, receiveShadow: true
        });
        list.forEach((p, i) => {
          const y = this.groundY(p.x, p.z);
          const s = p.scale || 1;
          pool.add({ position: [p.x, y, p.z], rotation: [0, p.yaw || 0, 0], scale: [s, s, s] });
        });
        pool.commit();
        if (window.__TOWN_DEBUG) {
          const m0 = new THREE.Matrix4(); pool.mesh.getMatrixAt(0, m0);
          const m1 = new THREE.Matrix4(); pool.mesh.getMatrixAt(1, m1);
          console.log('[town] pool', pool.mesh.name, 'geo', geo.uuid.slice(0, 8), 'cap', pool.capacity,
            'count', pool.mesh.count, 'm0', m0.elements.slice(12, 15).map(v => +v.toFixed(2)).join(','),
            'm1', m1.elements.slice(12, 15).map(v => +v.toFixed(2)).join(','));
        }
        this.group.add(pool.mesh);
        this.pools.push(pool);
        this.modelPools.push(pool);
        built++;
      }
      list.forEach(p => { p._modelled = true; });
    }
    this._modelled = new Set(placements.filter(p => p._modelled));
    await this.loadBell();
    return { models: built, instances: placements.length, failed };
  }

  /** The bell: one prop at the village centre, so the black ellipse is a real object. */
  async loadBell(url = 'assets/models/town/town.bell.glb') {
    if (!this.assets || this.bell) return this.bell;
    try {
      const entry = await this.assets.load(url);
      const obj = this.assets.place(entry, { castShadow: true, receiveShadow: true });
      const c = this.town ? this.town.board : { cx: 0, cz: -25 };
      const p = this.point(0.5, 0.62);
      obj.position.set(p.x, this.groundY(p.x, p.z), p.z);
      obj.scale.setScalar(1);
      this.group.add(obj);
      this.bell = obj;
    } catch (e) {
      console.warn('[world] bell not loaded, keeping the drawn one');
    }
    return this.bell;
  }

  /** True when a placement is being drawn by a real model rather than a stand-in. */
  _isModelled(h) { return !!(this._modelled && this._modelled.has(h)); }

  _rebuildGroundPath() {
    // the road is baked into the ground's vertex colours at build time; a new town needs the
    // colours rebuilt rather than a new mesh
    if (this.ground) this.ground.material.needsUpdate = true;
  }

  /** Ground point for a screen fraction, and the size of the world that view covers. */
  _measureMapping() {
    const P = this.mapPoint;
    const a = P(0.5, 0.40), b = P(0.5, 0.68), c = P(0.06, 0.68), d = P(0.94, 0.68);
    this.village = { x: b.x, z: b.z, r: Math.max(6, Math.hypot(d.x - c.x, d.z - c.z) * 0.42) };
    this.worldSpan = Math.max(18, Math.hypot(d.x - c.x, d.z - c.z) * 1.5);
    this.depth = Math.hypot(b.x - a.x, b.z - a.z);
  }

  point(u, v) {
    const p = this.mapPoint(u, v);
    p.y = this.groundY(p.x, p.z);
    return p;
  }

  // -------------------------------------------------------------- ground

  /** The road as a ribbon of quads: a real edge for about four triangles a segment. */
  _buildPath(roadPts) {
    if (!roadPts || roadPts.length < 2) return;
    if (this.pathMesh) { this.group.remove(this.pathMesh); this.pathMesh = null; }
    const halfW = Math.max(0.72, this.village.r * 0.085);
    const lift = 0.07;                        // above the ground so it never z-fights
    const verts = [], idx = [];
    const up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < roadPts.length; i++) {
      const a = roadPts[Math.max(0, i - 1)], b = roadPts[Math.min(roadPts.length - 1, i + 1)];
      t.set(b.x - a.x, 0, b.z - a.z);
      if (t.lengthSq() < 1e-9) t.set(0, 0, -1);
      t.normalize();
      n.crossVectors(up, t).normalize().multiplyScalar(halfW);
      const p = roadPts[i];
      verts.push(p.x - n.x, this.groundY(p.x - n.x, p.z - n.z) + lift, p.z - n.z);
      verts.push(p.x + n.x, this.groundY(p.x + n.x, p.z + n.z) + lift, p.z + n.z);
      if (i > 0) {
        const k = (i - 1) * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const dirt = new THREE.Color(PALETTE.dirt).multiplyScalar(1.06);   // inside the ground's value range
    // DoubleSide: the strip's winding depends on which way the road runs, and a single-sided
    // ribbon is invisible from above if it comes out clockwise
    const m = new THREE.MeshStandardMaterial({ color: dirt, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    this.pathMesh = new THREE.Mesh(g, m);
    this.pathMesh.name = 'path';
    this.pathMesh.receiveShadow = true;
    this.group.add(this.pathMesh);
  }

  _buildGround() {
    // sized to the board so the sky dome behind it can be seen: the old 70x70 quad
    // covered the whole frame and is why the sky, stars and horizon glow were never visible.
    // Sized to the board, not to a 70-unit field: a square that wide puts its far CORNER past
    // the top of the frame at 45 degrees of yaw, so the sky dome behind it is never seen.
    const GW = 70, GD = 80;   // in VIEW space: across the frame, and along the view axis
    const seg = 84;
    const geo = new THREE.PlaneGeometry(GW, GD, seg, seg);
    geo.rotateX(-Math.PI / 2);
    // square the quad to the VIEW, not to the world: at 45 degrees of yaw a world-aligned quad
    // projects as a diamond and its far edge lands as a diagonal with sky in one corner.
    const YAW = Math.PI / 4;              // CAMERA.yawDeg in boot.js
    geo.rotateY(YAW);
    // put the far edge's midpoint on the board's far edge at z -50, so the horizon is a
    // straight horizontal line across the frame whatever the yaw is
    geo.translate(this.village.x + Math.sin(YAW) * (GD / 2), 0, -50 + Math.cos(YAW) * (GD / 2));
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    // The material IS the palette row. No shadow row mixed in, no night multiplier on top:
    // the rig is what darkens a surface, and it does that exactly once. Value variation here is
    // +-6 percent around the row, which is texture, not a grade.
    const grass = new THREE.Color(PALETTE.grass);
    const dirt = new THREE.Color(PALETTE.dirt);
    const tmp = new THREE.Color();

    // the road: a band down the middle of the sim's pass, widening into the village
    // the track runs the full depth of the frame: it comes over the far rise, through the
    // village, and out past the watch post, so it is never only visible in the gaps between
    // houses. v is the screen fraction it is measured against, not a world axis.
    const roadPts = [];
    const RN = 16, V0 = 0.38, V1 = 0.80;
    for (let i = 0; i <= RN; i++) {
      const t = i / RN;
      const v = V0 + (V1 - V0) * t;
      roadPts.push(this.point(0.5 + Math.sin(t * Math.PI * 1.6) * 0.045, v));
    }

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, this.groundY(x, z));
      let rd = Infinity;
      for (let k = 0; k < roadPts.length - 1; k++) {
        const a = roadPts[k], b = roadPts[k + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l2 = dx * dx + dz * dz || 1;
        let t = ((x - a.x) * dx + (z - a.z) * dz) / l2;
        t = Math.max(0, Math.min(1, t));
        const dd = Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz));
        if (dd < rd) rd = dd;
      }
      // a path needs an EDGE: a narrow hard core with a short falloff, not a wide soft ramp,
      // which is what made this read as a smudge on the lens rather than a road
      // the path is its own quad strip now (see _buildPath): vertex painting can never give it
      // an edge, and raising the ground's density to fake one cost 80,000 triangles.
      const path = 0;
      const patch = 0.94 + (Math.sin(x * 0.7 + z * 0.5) * 0.5 + 0.5) * 0.12 + (this.rnd() - 0.5) * 0.05;
      tmp.copy(grass).multiplyScalar(patch);
      if (path > 0) tmp.lerp(dirt, path);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    this.ground = new THREE.Mesh(geo, this.material('ground'));
    this.ground.name = 'ground';
    this.ground.receiveShadow = true;
    this.group.add(this.ground);
    this._buildPath(roadPts);
  }

  // -------------------------------------------------------------- trees

  _buildTrees() {
    const near = coniferGeometry(7, 3);
    const far = coniferGeometry(5, 2);
    const COUNT = 300;
    this.treeNear = new InstancePool(near, this.material('foliage'), COUNT, { name: 'trees-near', colors: true });
    this.treeFar = new InstancePool(far, this.material('foliage'), COUNT, { name: 'trees-far', colors: true });
    const R = this.rnd;
    const cx = this.village.x, cz = this.village.z;
    const inner = this.village.r * 0.85;
    const outer = this.village.r * 3.4;
    let placed = 0;
    for (let i = 0; i < 900 && placed < COUNT; i++) {
      const a = R() * Math.PI * 2;
      const r = inner + Math.pow(R(), 0.6) * (outer - inner);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r * 1.15 - this.depth * 0.15;
      if (z > cz + this.village.r * 2.1) continue;   // the near foreground is the watch post
      const s = 0.8 + R() * 0.9;
      const y = this.groundY(x, z);
      const pool = r < inner + (outer - inner) * 0.45 ? this.treeNear : this.treeFar;
      // hue and saturation vary; value stays on the row, because value is the rig's job
      const tint = new THREE.Color().setHSL(0.30 + R() * 0.04, 0.34 + R() * 0.14, 0.52 + R() * 0.06);
      pool.add({ position: [x, y, z], rotation: [0, R() * 6.28, 0], scale: [s, s * (0.85 + R() * 0.45), s], color: tint });
      placed++;
    }
    this.treeNear.commit();
    this.treeFar.commit();
    this.group.add(this.treeNear.mesh, this.treeFar.mesh);
    this.pools.push(this.treeNear, this.treeFar);
  }

  // -------------------------------------------------------------- scenery

  _buildProps() {
    const R = this.rnd;
    const cx = this.village.x, cz = this.village.z;

    this.rockPool = new InstancePool(rockGeometry(), this.material('rock'), 40, { name: 'rocks', colors: true });
    for (let i = 0; i < 40; i++) {
      const a = R() * Math.PI * 2;
      const r = this.village.r * (1.1 + R() * 2.2);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r * 1.2;
      const s = 0.35 + R() * 0.9;
      this.rockPool.add({
        position: [x, this.groundY(x, z) + s * 0.12, z],
        rotation: [R() * 0.4, R() * 6.28, R() * 0.4],
        scale: [s, s, s],
        color: 0xb0b2b6
      });
    }
    this.rockPool.commit();
    this.group.add(this.rockPool.mesh);
    this.pools.push(this.rockPool);

    // fence along the village edge
    const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 1.0, 5);
    postGeo.translate(0, 0.5, 0);
    this.fencePool = new InstancePool(scaled(mergeStatic([{ geometry: postGeo, color: 0x7a5530 }])), this.material('wood'), 26, { name: 'fence' });
    const railParts = [];
    const n = 18;
    let prev = null;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const x = cx + (t - 0.5) * this.village.r * 2.4;
      const z = cz + this.village.r * 1.05 + Math.sin(t * 3.1) * 0.6;
      const y = this.groundY(x, z);
      this.fencePool.add({ position: [x, y, z], rotation: [0, 0, 0], scale: [1, 0.9 + R() * 0.2, 1] });
      if (prev) {
        const len = Math.hypot(x - prev.x, z - prev.z);
        for (const hy of [0.52, 0.84]) {
          const rail = new THREE.BoxGeometry(len, 0.06 * K, 0.06 * K);
          rail.rotateY(-Math.atan2(z - prev.z, x - prev.x));
          rail.translate((x + prev.x) / 2, (y + prev.y) / 2 + hy * K, (z + prev.z) / 2);
          railParts.push({ geometry: rail, color: 0x8a6236 });
        }
      }
      prev = { x, y, z };
    }
    this.fencePool.commit();
    this.group.add(this.fencePool.mesh);
    this.pools.push(this.fencePool);
    if (railParts.length) {
      const rails = new THREE.Mesh(mergeStatic(railParts), this.material('wood'));
      rails.castShadow = true; rails.receiveShadow = true;
      this.group.add(rails);
    }
  }

  _buildTower() {
    const p = this.point(0.86, 0.72);
    const tw = new THREE.Mesh(watchTowerGeometry(), this.material('wood'));
    tw.position.set(p.x, this.groundY(p.x, p.z), p.z);
    tw.rotation.y = -0.5;
    tw.castShadow = true; tw.receiveShadow = true;
    this.group.add(tw);
    this.towerPos = new THREE.Vector3(p.x, this.groundY(p.x, p.z) + 3.4, p.z);
  }

  _buildWatchPost() {
    const p = this.point(0.5, 0.95);
    const post = new THREE.Mesh(watchPostGeometry(), this.material('stone'));
    post.position.set(p.x, this.groundY(p.x, p.z), p.z);
    post.castShadow = true; post.receiveShadow = true;
    this.group.add(post);
    this.watchPost = post;

    this.rifle = new THREE.Mesh(rifleGeometry(), this.material('metal'));
    this.rifle.position.copy(post.position);
    this.rifle.rotation.y = -0.18;
    this.rifle.castShadow = true;
    this.group.add(this.rifle);
    this.muzzle = new THREE.Vector3(0, 1.02, -2.3).applyMatrix4(this.rifle.matrixWorld);
  }

  // -------------------------------------------------------------- pools that follow the sim

  _buildPools() {
    const MAX_HOUSES = 12;
    const MAX_FIRES = 10;
    const MAX_SITES = 8;

    this.houseGeos = [houseGeometry(0), houseGeometry(1), houseGeometry(2)];
    this.housePool = new InstancePool(this.houseGeos[0], this.material('house'), MAX_HOUSES, { name: 'houses', colors: true });
    this.group.add(this.housePool.mesh);
    this.pools.push(this.housePool);

    // a second pool per variant keeps variety without a second draw call per house
    this.housePools = this.houseGeos.map((g, i) => {
      const p = new InstancePool(g, this.material('house'), MAX_HOUSES, { name: 'houses' + i, colors: true });
      this.group.add(p.mesh);
      this.pools.push(p);
      return p;
    });
    this.group.remove(this.housePool.mesh);
    this.housePool.mesh.visible = false;

    this.windowPool = new InstancePool(new THREE.PlaneGeometry(0.44 * K, 0.52 * K), this.material('windowGlow'), MAX_HOUSES * 2, {
      name: 'windows', castShadow: false, receiveShadow: false, colors: true
    });
    this.windowPool.mesh.layers.enable(1);
    this.group.add(this.windowPool.mesh);

    this.brazierPool = new InstancePool(brazierGeometry(), this.material('stone'), MAX_FIRES, { name: 'braziers' });
    // one additive pool for every glow in the game: fires, torches, the muzzle flash
    this.glowPool = new InstancePool(new THREE.PlaneGeometry(1, 1), this.material('fireGlow'), 128, {
      name: 'glow', castShadow: false, receiveShadow: false, colors: true
    });
    this.glowPool.mesh.layers.enable(1);
    this.group.add(this.brazierPool.mesh, this.glowPool.mesh);
    this.pools.push(this.brazierPool);

    this.sitePool = new InstancePool(siteMarkerGeometry(), this.material('stone'), MAX_SITES, { name: 'sites' });
    this.group.add(this.sitePool.mesh);
    this.pools.push(this.sitePool);

    // Contact shadows: the replacement for the shadow pass on the tier that cannot afford it.
    // One instanced quad per object, a soft dark disc, one draw call for the whole scene. The
    // form stays readable, which is the condition for dropping real shadows at all.
    const disc = new THREE.PlaneGeometry(1, 1);
    disc.rotateX(-Math.PI / 2);
    this.contactMat = new THREE.ShaderMaterial({
      name: 'ContactShadow',
      uniforms: { uStrength: { value: 0.55 } },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uStrength;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float d = smoothstep(0.5, 0.08, length(p));
          if (d <= 0.001) discard;
          gl_FragColor = vec4(0.0, 0.0, 0.0, d * uStrength);
        }`,
      transparent: true, depthWrite: false
    });
    this.contactPool = new InstancePool(disc, this.contactMat, 64, { name: 'contact', castShadow: false, receiveShadow: false });
    this.contactPool.mesh.renderOrder = 1;
    this.contactPool.mesh.visible = false;
    this.group.add(this.contactPool.mesh);
  }

  // -------------------------------------------------------------- raiders

  _buildRaiders() {
    // A raider has to be findable in a dark frame held at arm's length. At 1.15K he was a black
    // speck on dark grass; at 1.55K he stands about 45 px tall on a 390-wide phone, which is a
    // figure rather than a dot. A little emissive keeps him off pure black without lighting him.
    const H = 1.75 * K * 1.55;
    const mat = this.material('actor').clone();
    mat.emissive = new THREE.Color(0x2a1a0c);
    mat.emissiveIntensity = 0.85;
    // Depth stays on for the body: drawing figures over the village puts them on the roofs. The
    // lantern is what stays visible when a near house occludes him (see the lantern pool below).
    this.template = createRaiderTemplate({ height: H, color: 0x24211f, accent: 0x7d332a, material: mat });
    // the torch is at the right hand in template space, so the lantern rides the same scale
    this.lantern = { s: H / 1.75 };
    this.raiderRoot = new THREE.Group();
    this.raiderRoot.name = 'raiders';
    this.group.add(this.raiderRoot);

    // The lanterns get their own pool, one extra draw call, because they are drawn with depth
    // test off: a raider spends much of the pass behind the near houses, and the warm point of
    // light is what has to stay findable. His body still respects depth; only the light does not.
    const lanternMat = this.material('fireGlow').clone();
    lanternMat.depthTest = false;
    lanternMat.depthWrite = false;
    this.lanternPool = new InstancePool(new THREE.PlaneGeometry(1, 1), lanternMat, 64, {
      name: 'lanterns', castShadow: false, receiveShadow: false, colors: true
    });
    this.lanternPool.mesh.renderOrder = 900;
    this.lanternPool.mesh.frustumCulled = false;   // the count changes every frame
    this.group.add(this.lanternPool.mesh);
  }

  _buildParticles() {
    this.embers = new EmberSystem({ count: 300, height: 2.2, spread: 0.35, size: 3.2 });
    this.smoke = new SmokeSystem({ count: 70, height: 5, spread: 1.1, size: 26 });
    this.group.add(this.embers.mesh, this.smoke.mesh);
  }

  setFireEmitters(list) {
    this.embers.setEmitters(list);
    this.smoke.setEmitters(list);
  }

  // -------------------------------------------------------------- frame

  update(dt, sim, camera) {
    this.time += dt;
    const S = sim.entities;
    const state = sim.state;
    const w = sim.w, h = sim.h;
    // the pass, in the sim's own terms, so the depth ramp is measured against the walk the
    // simulation actually uses rather than a number copied out of the 2D layout
    const L = (typeof window !== 'undefined' && window.W && window.W.L) || null;
    this._yTop = L ? L.pathTop : h * 0.408;
    this._ySpan = Math.max(1, (L ? L.townY : h * 0.665) - this._yTop);

    // houses: from the town description when the geometry lane has supplied one, otherwise from
    // the simulation. Both paths end in the same instanced pools, so nothing downstream changes.
    const housePools = this.housePools;
    housePools.forEach(p => { p.count = 0; });
    let windows = 0;
    if (this.geometryTown) {
      // the geometry lane's assembled village is drawing: the stand-ins stand down entirely
    } else if (this.town && this.town.houseCount) {
      let i = 0;
      const place = (h) => {
        if (this._isModelled(h)) { i++; return; }   // the model pool draws this one
        const variant = h.slot % 3;
        const pool = housePools[variant];
        const y = this.groundY(h.x, h.z);
        const s = h.scale || 1;
        const house = S.houses[i];
        let tint = h.tint === null || h.tint === undefined ? 0xffffff : h.tint;
        if (house && house.burn >= 1) tint = 0x33343a;
        else if (house && house.burn > 0) tint = 0xff8a3c;
        pool.add({ position: [h.x, y, h.z], rotation: [0, h.yaw, 0], scale: [s, s, s], color: tint });
        for (let k = 0; k < 2; k++) {
          const on = house && house.burn >= 1 ? 0x0e0903 : (house && house.burn > 0 ? 0xffc078 : 0xffb04a);
          this.windowPool.set(windows, [h.x + (k ? 0.33 : -0.33) * s, y + 0.52 * s, h.z + 0.68 * s],
            [0, h.yaw, 0], [s, s, s], on);
          windows++;
        }
        i++;
      };
      this.town.clusters.forEach(c => c.houses.forEach(place));
      if (this.town.landmark) place(this.town.landmark);
    } else {
    S.houses.forEach((house, i) => {
      const p = this.point(house.x / w, house.y / h);
      const variant = i % 3;
      const pool = housePools[variant];
      const s = 0.92 + ((i * 37) % 11) * 0.022;
      let tint = 0xffffff;
      if (house.burn >= 1) tint = 0x33343a;
      else if (house.burn > 0) tint = 0xff8a3c;
      pool.add({
        position: [p.x, this.groundY(p.x, p.z), p.z],
        rotation: [0, ((i * 53) % 7) * 0.16 - 0.5, 0],
        scale: [s, s, s],
        color: tint
      });
      for (let k = 0; k < 2; k++) {
        const on = house.burn >= 1 ? 0x0e0903 : (house.burn > 0 ? 0xffc078 : 0xffb04a);
        this.windowPool.set(windows, [p.x + (k ? 0.33 : -0.33) * s, this.groundY(p.x, p.z) + 0.52 * s, p.z + 0.68 * s],
          [0, 0, 0], [s, s, s], on);
        windows++;
      }
    });
    }
    housePools.forEach(p => { p.commit(); p.mesh.count = p.count; });
    if (this.contactPool.mesh.visible) {
      this.contactPool.count = 0;
      const src = this.town && this.town.houseCount
        ? this.town.clusters.reduce((a, c) => a.concat(c.houses), [])
        : S.houses.map((house) => { const p = this.point(house.x / w, house.y / h); return { x: p.x, z: p.z }; });
      src.forEach((house) => {
        const p = { x: house.x, z: house.z };
        this.contactPool.add({
          position: [p.x, this.groundY(p.x, p.z) + 0.012, p.z],
          rotation: [0, 0, 0], scale: [2.4, 1, 2.0]
        });
      });
      this.contactPool.commit();
    }
    this.windowPool.count = windows;
    this.windowPool.commit();

    // build sites: only when the sim is the thing placing the village. With a town description
    // the pads are the geometry lane's, and drawing both is the doubled marker in their frame.
    this.sitePool.count = 0;
    if (!this.town || !this.town.houseCount) (sim.sites || []).forEach(site => {
      const built = S.defs.some(d => Math.abs(d.x - site.x * w) < 2 && Math.abs(d.y - site.y * h) < 2);
      if (built) return;
      const p = this.point(site.x, site.y);
      this.sitePool.add({ position: [p.x, this.groundY(p.x, p.z), p.z], rotation: [0, 0.4, 0], scale: [1, 1, 1] });
    });
    this.sitePool.commit();

    // fires: braziers and glows sit on the treeline the sim already chose
    const fires = sim.fires || [];
    this.brazierPool.count = 0;
    const emitters = [];
    fires.forEach((f) => {
      const p = this.point(f.x / w, f.y / h);
      // the sim's fire rows sit above the mapped board: without this clamp they land past the
      // board's far edge and read as lamps hanging in the sky
      if (p.z < -48) p.z = -48;
      const y = this.groundY(p.x, p.z);
      this.brazierPool.add({ position: [p.x, y, p.z], scale: [1, 1, 1] });
      emitters.push({ x: p.x, y: y + 0.52, z: p.z, scale: 1 });
    });
    this.brazierPool.commit();
    if (emitters.length && this._emitterKey !== fires.length) {
      this._emitterKey = fires.length;
      this.setFireEmitters(emitters);
    }
    this._emitters = emitters;

    // raiders
    const live = new Set();
    let glowIndex = 0;
    const gq = camera ? camera.quaternion : new THREE.Quaternion();
    const fireColor = new THREE.Color(0xffb066);
    const glowStrength = 0.55;

    // fires first
    for (let i = 0; i < emitters.length; i++) {
      const e = emitters[i];
      this._scale.set(0.85, 0.85, 0.85);
      this._m.compose(this._v.set(e.x, e.y, e.z), gq, this._scale);
      this.glowPool.mesh.setMatrixAt(glowIndex, this._m);
      this.glowPool.mesh.setColorAt(glowIndex, fireColor.clone().multiplyScalar(glowStrength));
      glowIndex++;
    }
    let torch = 0;
    for (const r of S.raiders) {
      live.add(r.id);
      let actor = this.actors.get(r.id);
      if (!actor) {
        actor = new RaiderActor(this.template, { phase: (r.id * 0.37) % 1 });
        this.raiderRoot.add(actor.mesh);
        this.actors.set(r.id, actor);
      }
      const p = this.point(r.x / w, r.y / h);
      const y = this.groundY(p.x, p.z);
      actor.setPosition(p.x, y, p.z);
      // DEPTH. An orthographic camera draws a raider the same size at the top of the pass as at
      // the town line, and the one thing a player needs every second of a wave is which man is
      // nearest home. The 2D build bought that with a 0.42 to 1.27 scale ramp; here it is a small
      // ramp on the actor alone, 1.0 to 1.3, with the lantern doing the rest of the work. Houses,
      // trees and ground keep their scale: the diorama look depends on it.
      const depth = Math.max(0, Math.min(1, (r.y - this._yTop) / this._ySpan));
      actor.mesh.scale.setScalar(1 + 0.3 * depth);
      actor.visible = r.state !== 'gone';
      if (r.state === 'fall') {
        actor.mesh.rotation.z = -Math.min(1.45, r.t * 2.8);
      } else {
        actor.mesh.rotation.z = 0;
      }
      actor.update(dt, camera);

      if (r.state === 'walk' && torch < 30) {
        // the lantern the 2D build gives him: a wide warm halo with a hot core at the torch hand
        const s = this.lantern.s;
        actor.mesh.updateMatrixWorld();
        // matrixWorld already carries the size ramp, so the lantern rides the hand at any depth
        this._v.set(0.30 * s * 0.85, 1.02 * s, 0.12 * s).applyMatrix4(actor.mesh.matrixWorld);

        const d2 = Math.max(0, Math.min(1, (r.y - this._yTop) / this._ySpan));
        const halo = 0.95 + 0.6 * d2;          // the near lantern is the brighter one
        this._scale.set(1.25 * halo, 1.25 * halo, 1.25);
        this._m.compose(this._v, gq, this._scale);
        this.lanternPool.mesh.setMatrixAt(torch * 2, this._m);
        this.lanternPool.mesh.setColorAt(torch * 2, fireColor.clone().multiplyScalar(0.55 + 0.85 * d2));

        this._scale.set(0.36 * halo, 0.36 * halo, 0.36);
        this._m.compose(this._v, gq, this._scale);
        this.lanternPool.mesh.setMatrixAt(torch * 2 + 1, this._m);
        this.lanternPool.mesh.setColorAt(torch * 2 + 1, new THREE.Color(0xffe2b4).multiplyScalar(1.2 + 1.0 * d2));
        torch++;
      }
    }
    this.glowPool.mesh.count = glowIndex;
    this.glowPool.mesh.instanceMatrix.needsUpdate = true;
    this.lanternPool.mesh.count = torch * 2;
    this.lanternPool.mesh.instanceMatrix.needsUpdate = true;
    if (this.lanternPool.mesh.instanceColor) this.lanternPool.mesh.instanceColor.needsUpdate = true;
    if (this.glowPool.mesh.instanceColor) this.glowPool.mesh.instanceColor.needsUpdate = true;

    for (const [id, actor] of this.actors) {
      if (!live.has(id)) {
        if (actor.mesh.parent) actor.mesh.parent.remove(actor.mesh);
        actor.dispose();
        this.actors.delete(id);
      }
    }

    const glow = state === 'telegraph' ? 0.4 : 1.0;
    this.embers.update(this.time);
    this.smoke.update(this.time);
    this.embers.setOpacity(glow);
  }

  /** Muzzle position in world space, for the flash and the tracer. */
  /** The stone sill and rifle read from the ridge camera, not from the board. */
  setWatchPostVisible(on) {
    if (this.rifle) this.rifle.visible = on;
    if (this.watchPost) this.watchPost.visible = on;
  }

  muzzlePosition() {
    if (!this.rifle) return null;
    this.rifle.updateMatrixWorld();
    return this._v.set(0, 1.02 * K, -2.3 * K).applyMatrix4(this.rifle.matrixWorld).clone();
  }

  setQuality(tier) {
    this.tier = tier;
    const f = tier.instances ?? 1;
    this.treeNear && this.treeNear.setVisibleFraction(f);
    this.treeFar && this.treeFar.setVisibleFraction(Math.min(1, f + 0.3));
    this.rockPool && this.rockPool.setVisibleFraction(f);
    this.fencePool && this.fencePool.setVisibleFraction(Math.max(0.4, f));
    const cast = tier.shadows !== 'off';
    for (const pool of this.pools) pool.mesh.castShadow = cast;
    if (this.ground) this.ground.receiveShadow = cast;
    // when the shadow pass goes, the form has to come from somewhere: contact shadows do it
    if (this.contactPool) this.contactPool.mesh.visible = !cast;
    // and on the tier with no lights at all, the key is baked into the vertex colours
    this.setBaked(!!tier.direct);
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
    this.actors.forEach(a => a.dispose());
    this.actors.clear();
  }
}
