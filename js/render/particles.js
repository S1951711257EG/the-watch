// GPU-driven particles.
//
// Embers, smoke and sparks move in the vertex shader from a seed and one clock uniform, so a
// thousand of them cost one draw call and no per-frame CPU work. Nothing is simulated on the
// main thread, nothing allocates, nothing touches the garbage collector mid-wave.
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Embers: hot points that rise, drift and fade. One Points object for every fire in the scene.
 * Emitters are just origins; call setEmitters() whenever the fires change.
 */
export class EmberSystem {
  constructor({ count = 420, height = 3.4, spread = 0.7, size = 9, color = 0xff9a45, seed = 7 } = {}) {
    this.count = count;
    this.height = height;
    this.spread = spread;
    const rnd = rng(seed);
    const pos = new Float32Array(count * 3);
    const seedA = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seedA[i * 4 + 0] = rnd();                 // phase
      seedA[i * 4 + 1] = 0.35 + rnd() * 0.9;    // speed
      seedA[i * 4 + 2] = rnd() * 6.283;         // drift angle
      seedA[i * 4 + 3] = 0.4 + rnd() * 0.8;     // size
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); // filled by setEmitters
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 120);

    this.material = new THREE.ShaderMaterial({
      name: 'Embers',
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: height },
        uSpread: { value: spread },
        uSize: { value: size },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: 1.0 }
      },
      vertexShader: /* glsl */`
        attribute vec4 aSeed;
        uniform float uTime, uHeight, uSpread, uSize;
        varying float vLife;
        void main() {
          float life = fract(uTime * 0.32 * aSeed.y + aSeed.x);
          vec3 p = position;
          p.y += life * uHeight;
          p.x += sin(aSeed.z + uTime * 1.3) * uSpread * life * 1.6;
          p.z += cos(aSeed.z * 1.7 + uTime * 0.9) * uSpread * life * 1.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float fade = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.45, 1.0, life));
          vLife = fade;
          gl_PointSize = uSize * aSeed.w * fade * (28.0 / max(1.0, -mv.z)) * 4.0;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vLife;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = smoothstep(0.5, 0.0, length(p));
          if (d <= 0.001) discard;
          gl_FragColor = vec4(uColor * (0.7 + vLife), d * vLife * uOpacity);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    });

    this.mesh = new THREE.Points(geo, this.material);
    this.mesh.name = 'embers';
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(1);   // bloom layer
    this.emitters = [];
  }

  /** @param {{x:number,y:number,z:number,scale?:number}[]} emitters */
  setEmitters(emitters) {
    this.emitters = emitters;
    const pos = this.mesh.geometry.attributes.position;
    const rnd = rng(1234);
    const n = this.count;
    const per = Math.max(1, Math.floor(n / Math.max(1, emitters.length)));
    for (let i = 0; i < n; i++) {
      const e = emitters[Math.min(emitters.length - 1, Math.floor(i / per))] || { x: 0, y: 0, z: 0, scale: 1 };
      const r = (rnd() - 0.5) * 0.5 * (e.scale || 1);
      pos.setXYZ(i, e.x + r, e.y + rnd() * 0.25, e.z + (rnd() - 0.5) * 0.5 * (e.scale || 1));
    }
    pos.needsUpdate = true;
  }

  update(time) { this.material.uniforms.uTime.value = time; }
  setOpacity(v) { this.material.uniforms.uOpacity.value = v; }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

/** Smoke: slow, soft, low-contrast columns. Same trick, opposite motion. */
export class SmokeSystem {
  constructor({ count = 90, height = 6, spread = 1.6, size = 46, color = 0x2a2a2e, seed = 21 } = {}) {
    this.count = count;
    const rnd = rng(seed);
    const pos = new Float32Array(count * 3);
    const seedA = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      seedA[i * 4 + 0] = rnd();
      seedA[i * 4 + 1] = 0.16 + rnd() * 0.22;
      seedA[i * 4 + 2] = rnd() * 6.283;
      seedA[i * 4 + 3] = 0.5 + rnd() * 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 120);

    this.material = new THREE.ShaderMaterial({
      name: 'Smoke',
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: height },
        uSpread: { value: spread },
        uSize: { value: size },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: 0.16 }
      },
      vertexShader: /* glsl */`
        attribute vec4 aSeed;
        uniform float uTime, uHeight, uSpread, uSize;
        varying float vLife;
        void main() {
          float life = fract(uTime * 0.09 * aSeed.y * 4.0 + aSeed.x);
          vec3 p = position;
          p.y += life * uHeight;
          p.x += sin(aSeed.z + uTime * 0.25) * uSpread * life;
          p.z += cos(aSeed.z * 1.3 + uTime * 0.2) * uSpread * life;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vLife = smoothstep(0.0, 0.25, life) * (1.0 - smoothstep(0.55, 1.0, life));
          gl_PointSize = uSize * aSeed.w * (0.4 + life) * (30.0 / max(1.0, -mv.z));
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vLife;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = smoothstep(0.5, 0.05, length(p));
          if (d <= 0.001) discard;
          gl_FragColor = vec4(uColor, d * vLife * uOpacity);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    this.mesh = new THREE.Points(geo, this.material);
    this.mesh.name = 'smoke';
    this.mesh.frustumCulled = false;
  }

  setEmitters(emitters) {
    const pos = this.mesh.geometry.attributes.position;
    const rnd = rng(99);
    const n = this.count;
    const per = Math.max(1, Math.floor(n / Math.max(1, emitters.length)));
    for (let i = 0; i < n; i++) {
      const e = emitters[Math.min(emitters.length - 1, Math.floor(i / per))] || { x: 0, y: 0, z: 0, scale: 1 };
      pos.setXYZ(i, e.x + (rnd() - 0.5) * 0.6, e.y + 0.3, e.z + (rnd() - 0.5) * 0.6);
    }
    pos.needsUpdate = true;
  }

  update(time) { this.material.uniforms.uTime.value = time; }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

/** The muzzle flash: one additive quad and one short, hard light. Fires on the shot. */
export class MuzzleFlash {
  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffe0a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'muzzleFlash';
    this.mesh.layers.enable(1);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.light = new THREE.PointLight(0xffb066, 0, 14, 2);
    this.light.castShadow = false;
    this.t = 0;
    this.duration = 0.11;
    this.scale = 1.2;
  }

  fire() { this.t = this.duration; this.mesh.visible = true; }

  update(dt, camera) {
    if (this.t <= 0) { this.mesh.visible = false; this.light.intensity = 0; return; }
    this.t -= dt;
    const k = Math.max(0, this.t / this.duration);
    this.material.opacity = k * 0.95;
    const s = this.scale * (1.6 - k * 0.6);
    this.mesh.scale.set(s, s, s);
    this.light.intensity = 160 * k;
    if (camera) this.mesh.quaternion.copy(camera.quaternion);
  }

  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}
