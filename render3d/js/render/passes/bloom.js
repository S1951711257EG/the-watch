// Selective glow.
//
// The bloom the budget can afford. Only the objects on the glow layer are drawn, into a
// half-resolution buffer, blurred with two dual-filter passes, and then added back in linear
// HDR by the film pass. That is three draws and two small targets, instead of UnrealBloomPass's
// five mips and ten targets, and it never touches the main ping-pong buffers.
//
// Strength is capped by the art direction at 0.12 of the light colour at 1.5 units of radius.
// The cap lives in theme-3d.js, not here.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { LOOK } from '../theme-3d.js';

const QUAD_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// 9-tap gaussian, separable. Weights are the standard dual-filter pair.
const BLUR_FRAG = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec2 o1 = uDir * uTexel * 1.3846153846;
    vec2 o2 = uDir * uTexel * 3.2307692308;
    vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
    c += texture2D(tDiffuse, vUv + o1).rgb * 0.3162162162;
    c += texture2D(tDiffuse, vUv - o1).rgb * 0.3162162162;
    c += texture2D(tDiffuse, vUv + o2).rgb * 0.0702702703;
    c += texture2D(tDiffuse, vUv - o2).rgb * 0.0702702703;
    gl_FragColor = vec4(c, 1.0);
  }`;

export class GlowPass extends Pass {
  constructor(renderer, scene, camera, opts = {}) {
    super();
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.layer = opts.layer ?? 1;
    this.scale = opts.scale ?? 0.5;
    this.iterations = opts.iterations ?? 2;
    this.needsSwap = false;          // we never touch the ping-pong buffers

    const rtOpts = { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false };
    this.rtA = new THREE.WebGLRenderTarget(256, 256, rtOpts);
    this.rtB = new THREE.WebGLRenderTarget(256, 256, rtOpts);
    this.rtA.texture.name = 'glowA';
    this.rtB.texture.name = 'glowB';

    this.blurMat = new THREE.ShaderMaterial({
      name: 'GlowBlur',
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uDir: { value: new THREE.Vector2(1, 0) }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: BLUR_FRAG,
      depthTest: false,
      depthWrite: false
    });
    this.quad = new FullScreenQuad(this.blurMat);
  }

  setSize(width, height) {
    const w = Math.max(1, Math.round(width * this.scale));
    const h = Math.max(1, Math.round(height * this.scale));
    this.rtA.setSize(w, h);
    this.rtB.setSize(w, h);
    this.blurMat.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  setResolutionScale(s) { this.scale = s; if (this._w) this.setSize(this._w, this._h); }

  get texture() { return this.rtA.texture; }

  render(renderer, writeBuffer, readBuffer) {
    if (!this.enabled) return;
    const scene = this.scene;
    const camera = this.camera;
    const bg = scene.background;
    const mask = camera.layers.mask;
    const clearColor = new THREE.Color();
    renderer.getClearColor(clearColor);
    const clearAlpha = renderer.getClearAlpha();

    // 1. draw only the glowing things, into half res, on black
    scene.background = null;
    camera.layers.set(this.layer);
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(this.rtA);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    camera.layers.mask = mask;
    scene.background = bg;
    renderer.setClearColor(clearColor, clearAlpha);

    // 2. separable blur, ping-pong
    const u = this.blurMat.uniforms;
    for (let i = 0; i < this.iterations; i++) {
      u.tDiffuse.value = this.rtA.texture;
      u.uDir.value.set(1, 0);
      renderer.setRenderTarget(this.rtB);
      this.quad.render(renderer);

      u.tDiffuse.value = this.rtB.texture;
      u.uDir.value.set(0, 1);
      renderer.setRenderTarget(this.rtA);
      this.quad.render(renderer);
    }
    renderer.setRenderTarget(null);
  }

  dispose() {
    this.rtA.dispose();
    this.rtB.dispose();
    this.blurMat.dispose();
    this.quad.dispose();
  }
}

export const GLOW_CAP = LOOK.bloom;
