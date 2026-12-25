// The film finish: a colour grade, a vignette and grain, as three separate passes so each
// one can be switched and measured on its own. They run after OutputPass, in display space,
// where lift/gamma/gain behaves like a grading suite rather than like a multiply on HDR.
import * as THREE from 'three';

const vert = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// Night grade: cool the shadows, keep the fires warm, hold the blacks off pure black so the
// silhouettes read, and pull a little saturation out of everything except the highlights.
export const GradeShader = {
  name: 'NightGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uLift: { value: new THREE.Color(0.012, 0.020, 0.040) },
    uGain: { value: new THREE.Color(1.06, 1.0, 0.94) },
    uContrast: { value: 1.07 },
    uSaturation: { value: 0.92 },
    uExposure: { value: 1.0 }
  },
  vertexShader: vert,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uExposure;
    varying vec2 vUv;

    vec3 sat(vec3 c, float s) {
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      return mix(vec3(l), c, s);
    }

    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      vec3 c = t.rgb * uExposure;
      c = c * uGain + uLift * (1.0 - c);
      c = (c - 0.5) * uContrast + 0.5;
      c = sat(c, uSaturation);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
    }`
};

export const VignetteShader = {
  name: 'VignetteShader',
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.42 },
    uSoftness: { value: 0.55 },
    uAspect: { value: 0.46 }
  },
  vertexShader: vert,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    uniform float uSoftness;
    uniform float uAspect;
    varying vec2 vUv;
    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      vec2 p = (vUv - 0.5) * vec2(1.0, 1.0 / max(0.001, uAspect));
      float d = length(p) * 1.42;
      float v = smoothstep(uSoftness, 1.05, d);
      gl_FragColor = vec4(t.rgb * (1.0 - v * uAmount), t.a);
    }`
};

export const GrainShader = {
  name: 'GrainShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAmount: { value: 0.035 },
    uRes: { value: new THREE.Vector2(390, 844) }
  },
  vertexShader: vert,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAmount;
    uniform vec2 uRes;
    varying vec2 vUv;

    float hash(vec2 p) {
      p = fract(p * vec2(443.897, 441.423));
      p += dot(p, p.yx + 19.19);
      return fract((p.x + p.y) * p.x);
    }

    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      // grain is strongest in the mid tones and dies in the blacks, like real film
      float l = dot(t.rgb, vec3(0.2126, 0.7152, 0.0722));
      float w = smoothstep(0.0, 0.18, l) * (1.0 - smoothstep(0.75, 1.0, l));
      float n = hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5;
      gl_FragColor = vec4(t.rgb + n * uAmount * w, t.a);
    }`
};
