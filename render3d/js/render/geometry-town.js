// LOCAL PATCH by the geometry lane, against stack tarball commit 6b01fca. NOT the shipped stack.
// Purpose: prove the model seam end to end by drawing real slot models where the stack draws its
// stand-in primitives. Colour is untouched: no tint, no grade, no exposure. Geometry only.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// atlas blocks, measured from colormap.png: same row, 64x128 each, pure +u shift

export async function buildGeometryTown({ world, town, base = '/models/' }) {
  const loader = new GLTFLoader();
  const files = {
    base: base + 'town/town.base.glb',
    wall: base + 'town/town.wall.glb',
    roof: base + 'town/town.roof.high.glb',
    chimney: base + 'town/town.chimney.glb',
    bell: base + 'town/town.bell.glb',
    tree: base + 'detail-tree.glb'
  };
  const proto = {};
  await Promise.all(Object.entries(files).map(async ([k, url]) => {
    const g = await loader.loadAsync(url);
    g.scene.updateMatrixWorld(true);
    proto[k] = g.scene;
  }));

  const buckets = new Map();
  const push = (protoKey, matrix, fam = 0) => {
    proto[protoKey].traverse((c) => {
      if (!c.isMesh) return;
      const key = c.geometry.uuid + '|' + c.material.uuid + '|' + fam;
      if (!buckets.has(key)) {
        const geo = c.geometry;
        buckets.set(key, { geo, mat: c.material, list: [] });
      }
      buckets.get(key).list.push(new THREE.Matrix4().multiplyMatrices(matrix, c.matrixWorld));
    });
  };

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const house = (h) => {
    const w = h.w || 2.4, d = h.d || 2.2, hh = h.h || 1.8, yaw = h.yaw || h.rotationY || 0;
    const fam = 0;   // colour is the stack's per-family multiply; no UV shift
    const ground = world.groundY ? world.groundY(h.x, h.z) : 0;
    const root = new THREE.Matrix4().compose(new THREE.Vector3(h.x, ground, h.z),
      q.clone().setFromAxisAngle(up, yaw), s3.clone().set(1, 1, 1));
    const local = (px, py, pz, ry, sx, sy, sz) => root.clone().multiply(new THREE.Matrix4().compose(
      new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromAxisAngle(up, ry || 0),
      new THREE.Vector3(sx, sy, sz)));
    const halfW = w / 2, halfD = d / 2;
    push('base', local(0, 0, 0, 0, w / 2, 1, d / 2));
    push('wall', local(halfW - 0.5, 0, 0, 0, 1, hh, d), fam);
    push('wall', local(-(halfW - 0.5), 0, 0, Math.PI, 1, hh, d), fam);
    push('wall', local(0, 0, halfD - 0.5, -Math.PI / 2, 1, hh, w), fam);
    push('wall', local(0, 0, -(halfD - 0.5), Math.PI / 2, 1, hh, w), fam);
    push('roof', local(0, hh, 0, 0, w / 1.071, 0.55, d));
    push('chimney', local(w * 0.24, hh + 0.55, -d * 0.16, 0.2, 1.2, 1, 1.2));
  };

  (town.clusters || []).forEach((c) => (c.houses || []).forEach(house));
  if (town.landmark) house(Object.assign({ w: 3.4, d: 3.0, h: 2.9 }, town.landmark));

  const group = new THREE.Group();
  group.name = 'geometry-town';
  for (const [, b] of buckets) {
    const im = new THREE.InstancedMesh(b.geo, b.mat, b.list.length);
    b.list.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
    group.add(im);
  }
  if (town.bell) {
    const g = proto.bell.clone(true);
    g.position.set(town.bell.x, world.groundY ? world.groundY(town.bell.x, town.bell.z) : 0, town.bell.z);
    g.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    group.add(g);
  }
  if (town.trees && town.trees.length) {
    const src = [];
    proto.tree.traverse((c) => { if (c.isMesh) src.push(c); });
    src.forEach((c) => {
      const im = new THREE.InstancedMesh(c.geometry, c.material, town.trees.length);
      town.trees.forEach((t, i) => {
        const s = t.scale || 1;
        im.setMatrixAt(i, new THREE.Matrix4().compose(
          new THREE.Vector3(t.x, world.groundY ? world.groundY(t.x, t.z) : 0, t.z),
          new THREE.Quaternion().setFromAxisAngle(up, t.yaw || t.rotationY || 0), new THREE.Vector3(s, s, s)));
      });
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      group.add(im);
    });
  }
  world.group.add(group);
  world.geometryTown = group;
  let tris = 0, calls = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    calls++;
    const g = o.geometry;
    const n = g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0);
    tris += (n / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  return { calls, tris: Math.round(tris), buckets: buckets.size, houses: (town.clusters || []).reduce((n, c) => n + c.houses.length, 0) + (town.landmark ? 1 : 0) };
}
