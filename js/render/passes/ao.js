// Ambient occlusion, depth only.
//
// Normals are rebuilt from the depth buffer with screen-space derivatives, which is exactly
// right for flat-shaded low-poly: every triangle gets its own faceted normal for free, so no
// normal pass and no extra render target. Ten taps on a rotated spiral, multiplied straight
// into the colour. It is the first pass the ladder drops.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const AOShader = {
  name: 'DepthAOSShader',
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uProj: { value: new THREE.Matrix4() },
    uProjInv: { value: new THREE.Matrix4() },
    uRes: { value: new THREE.Vector2(1, 1) },
    uRadius: { value: 0.6 },
    uIntensity: { value: 1.0 },
    uBias: { value: 0.025 },
    uSamples: { value: 10 },
    uFrame: { value: 0 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform mat4 uProj;
    uniform mat4 uProjInv;
    uniform vec2 uRes;
    uniform float uRadius;
    uniform float uIntensity;
    uniform float uBias;
    uniform float uSamples;
    uniform float uFrame;
    varying vec2 vUv;

    vec3 viewPos(vec2 uv) {
      float d = texture2D(tDepth, uv).x;
      vec4 clip = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      vec4 v = uProjInv * clip;
      return v.xyz / v.w;
    }

    // 12 step spiral, deterministic per pixel
    vec3 kernel(float i) {
      float a = i * 2.39996323;               // golden angle
      float r = sqrt((i + 0.5) / uSamples);
      return vec3(cos(a) * r, sin(a) * r, 0.35 + 0.65 * fract(i * 0.618));
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      float d = texture2D(tDepth, vUv).x;
      if (d >= 0.99999) { gl_FragColor = base; return; }

      vec3 p = viewPos(vUv);
      vec3 n = normalize(cross(dFdx(p), dFdy(p)));
      if (n.z < 0.0) n = -n;

      float rot = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uFrame) * 43758.5453) * 6.2831853;
      float c = cos(rot), s = sin(rot);
      mat2 r2 = mat2(c, -s, s, c);

      float radius = uRadius * clamp(-p.z * 0.09, 0.12, 1.0);
      float occ = 0.0;
      for (int i = 0; i < 12; i++) {
        if (float(i) >= uSamples) break;
        vec3 k = kernel(float(i));
        vec2 dir = normalize(r2 * k.xy + vec2(1e-5));
        vec3 sp = p + vec3(dir * k.z * radius, 0.0);
        sp.z += k.z * radius * 0.35;
        vec4 clip = uProj * vec4(sp, 1.0);
        vec2 suv = (clip.xy / clip.w) * 0.5 + 0.5;
        float sd = texture2D(tDepth, suv).x;
        vec3 spv = viewPos(suv);
        float diff = p.z - spv.z;
        float range = smoothstep(0.0, 1.0, radius / max(1e-4, abs(diff)));
        occ += step(uBias * radius, diff) * range;
      }
      float ao = 1.0 - (occ / uSamples) * uIntensity;
      ao = clamp(ao, 0.0, 1.0);
      gl_FragColor = vec4(base.rgb * ao, base.a);
    }`
};

export class AOPass extends Pass {
  constructor(camera, opts = {}) {
    super();
    this.camera = camera;
    this.material = new THREE.ShaderMaterial({
      name: 'DepthAO',
      uniforms: THREE.UniformsUtils.clone(AOShader.uniforms),
      vertexShader: AOShader.vertexShader,
      fragmentShader: AOShader.fragmentShader,
      depthTest: false,
      depthWrite: false
    });
    this.material.uniforms.uSamples.value = opts.samples ?? 10;
    this.material.uniforms.uRadius.value = opts.radius ?? 0.6;
    this.material.uniforms.uIntensity.value = opts.intensity ?? 1.0;
    this.quad = new FullScreenQuad(this.material);
    this.needsSwap = true;
    this._frame = 0;
  }

  setSamples(n) { this.material.uniforms.uSamples.value = Math.max(2, Math.min(12, n)); }
  setRadius(v) { this.material.uniforms.uRadius.value = v; }
  setIntensity(v) { this.material.uniforms.uIntensity.value = v; }
  setSize(w, h) { this.material.uniforms.uRes.value.set(w, h); }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = readBuffer.depthTexture ? readBuffer.depthTexture : null;
    if (!u.tDepth.value) {           // no depth attached: pass the frame through untouched
      this.quad.material = new THREE.MeshBasicMaterial({ map: readBuffer.texture, depthTest: false, depthWrite: false });
    }
    u.uProj.value.copy(this.camera.projectionMatrix);
    u.uProjInv.value.copy(this.camera.projectionMatrixInverse);
    u.uFrame.value = (this._frame = (this._frame + 1) % 64);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}
