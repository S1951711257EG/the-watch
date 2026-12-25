// Skinned actors and animation LOD.
//
// Each raider is a real SkinnedMesh with its own AnimationMixer, started at its own phase so
// a column of them never marches in lockstep. Off-screen raiders do not tick at all, and far
// ones tick at a third of the rate: animation is the first thing that eats a phone's frame,
// and it is the easiest to skip without anyone noticing.
import * as THREE from 'three';

/** Low-poly humanoid: rigid-skinned boxes on an eight-bone skeleton, with a walk cycle. */
export function createRaiderTemplate({ height = 1.75, color = 0x1b1a1a, accent = 0x6d2b24, material = null } = {}) {
  const s = height / 1.75;

  const bones = [];
  const mk = (name, pos, parent) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(pos[0], pos[1], pos[2]);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };
  const root = mk('root', [0, 0, 0], null);
  const hips = mk('hips', [0, 0.86, 0], root);
  const spine = mk('spine', [0, 0.30, 0], hips);
  const head = mk('head', [0, 0.46, 0], spine);
  const armL = mk('armL', [-0.24, 0.30, 0], spine);
  const armR = mk('armR', [0.24, 0.30, 0], spine);
  const legL = mk('legL', [-0.11, 0.0, 0], hips);
  const legR = mk('legR', [0.11, 0.0, 0], hips);

  // body parts in bind pose, each rigidly bound to one bone
  const parts = [
    { bone: spine, size: [0.42, 0.52, 0.26], pos: [0, 1.16, 0], color },
    { bone: head, size: [0.24, 0.26, 0.24], pos: [0, 1.60, 0], color: 0x141313 },
    { bone: armL, size: [0.12, 0.44, 0.12], pos: [-0.24, 1.12, 0], color },
    { bone: armR, size: [0.12, 0.44, 0.12], pos: [0.24, 1.12, 0], color },
    { bone: legL, size: [0.15, 0.52, 0.15], pos: [-0.11, 0.60, 0], color: 0x161515 },
    { bone: legR, size: [0.15, 0.52, 0.15], pos: [0.11, 0.60, 0], color: 0x161515 },
    { bone: spine, size: [0.46, 0.14, 0.30], pos: [0, 1.40, 0], color: accent },   // shoulders
    { bone: armR, size: [0.07, 0.34, 0.07], pos: [0.30, 1.02, 0.12], color: 0x3a2a18 } // torch
  ];

  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];
  const skinIndex = [];
  const skinWeight = [];
  let vOffset = 0;
  const boneIndex = new Map(bones.map((b, i) => [b, i]));
  const c = new THREE.Color();

  for (const part of parts) {
    const g = new THREE.BoxGeometry(part.size[0] * s, part.size[1] * s, part.size[2] * s);
    g.translate(part.pos[0] * s, part.pos[1] * s, part.pos[2] * s);
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const idx = g.index;
    c.set(part.color);
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colors.push(c.r, c.g, c.b);
      skinIndex.push(boneIndex.get(part.bone), 0, 0, 0);
      skinWeight.push(1, 0, 0, 0);
    }
    for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + vOffset);
    vOffset += pos.count;
    g.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  const skeleton = new THREE.Skeleton(bones);
  const mat = material || new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true, dithering: true
  });
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.envMapIntensity = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(root);
  mesh.bind(skeleton);
  mesh.updateMatrixWorld(true);

  // walk cycle: legs and arms counter-swing, hips bob twice per stride
  const dur = 1.0;
  const times = [0, 0.25, 0.5, 0.75, 1.0];
  const swing = (bone, axis, amount, offset = 0) => new THREE.QuaternionKeyframeTrack(
    bone.uuid + '.quaternion',
    times.map(t => t * dur),
    // quaternions around x with the given amount and phase
    times.map((t, i) => {
      const a = Math.sin((t + offset) * Math.PI * 2) * amount;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(a, 0, 0));
      return [q.x, q.y, q.z, q.w];
    }).flat()
  );

  const clip = new THREE.AnimationClip('walk', dur, [
    swing(legL, 'x', 0.55, 0.0),
    swing(legR, 'x', 0.55, 0.5),
    swing(armL, 'x', 0.38, 0.5),
    swing(armR, 'x', 0.30, 0.0)
  ]);

  return { mesh, clip, bones, height: height };
}

/** One walking raider: cloned skinned mesh, own mixer, own phase, own LOD state. */
export class RaiderActor {
  constructor(template, { color, phase = 0 } = {}) {
    this.mesh = template.mesh.clone(true);
    // SkeletonUtils-style rebind: cloning a SkinnedMesh keeps bone references pointing at the
    // original skeleton unless we rebuild them, so rebuild from the clone's own hierarchy.
    const bones = [];
    this.mesh.traverse(o => { if (o.isBone) bones.push(o); });
    this.mesh.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    this.mesh.bind(skeleton);
    // per-raider tint is a material clone only when a tint is actually asked for
    if (color !== undefined) {
      this.mesh.material = this.mesh.material.clone();
      this.mesh.material.color = new THREE.Color(color);
    }
    this.mixer = new THREE.AnimationMixer(this.mesh);
    this.action = this.mixer.clipAction(template.clip);
    this.action.play();
    this.action.time = phase;
    this.mixer.update(0);
    this.phase = phase;
    this.tick = 0;
    this.visible = true;
    this._v = new THREE.Vector3();
    this._frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
  }

  /** @returns {boolean} whether the animation advanced this frame */
  update(dt, camera, { near = 22, mid = 46, rate = 1 } = {}) {
    this._v.setFromMatrixPosition(this.mesh.matrixWorld);
    const dist = camera.position.distanceTo(this._v);

    // screen test: a raider behind the camera or outside the frame costs nothing
    this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._m);
    const onScreen = this._frustum.containsPoint(this._v);
    this.mesh.visible = onScreen && this.visible;
    if (!onScreen) return false;

    let step = rate;
    if (dist > mid) step = rate / 3;
    else if (dist > near) step = rate / 2;
    this.tick += step;
    const whole = Math.floor(this.tick);
    if (whole >= 1) {
      this.tick -= whole;
      this.mixer.update(dt * whole * 0.999);
      return true;
    }
    return false;
  }

  setPosition(x, y, z) { this.mesh.position.set(x, y, z); }
  setRotationY(a) { this.mesh.rotation.y = a; }
  dispose() {
    this.mixer.stopAllAction();
    this.mesh.geometry.dispose();
  }
}
