// The film pass: tone map, colour grade, vignette and grain in one composite.
//
// The budget allows one composite pass, so this is it. Tone mapping comes first (ACES, the same
// fit three uses), then everything else works in display space where a grade behaves the way a
// colourist expects. Each part has its own switch and its own uniform, so any of them can be
// turned off and measured on its own:
//
//   stack.setFilm('grade' | 'vignette' | 'grain', false)
//
// When the budget is not the constraint, stack.useSplitFilm(true) installs the three effects as
// three separate passes instead (see passes/grade.js) and this one steps aside.
import * as THREE from 'three';
import { LOOK } from '../theme-3d.js';

export const FilmShader = {
  name: 'FilmShader',
  uniforms: {
    tDiffuse: { value: null },
    tGlow: { value: null },
    uGlow: { value: 0.0 },
    uExposure: { value: 1.12 },
    uLift: { value: new THREE.Vector3(...LOOK.grade.lift) },
    uGain: { value: new THREE.Vector3(...LOOK.grade.gain) },
    uContrast: { value: LOOK.grade.contrast },
    uSaturation: { value: LOOK.grade.saturation },
    uGrade: { value: 1.0 },
    uVignette: { value: LOOK.grade.vignette },
    uVigOn: { value: 1.0 },
    uGrain: { value: LOOK.grade.grain },
    uGrainOn: { value: 1.0 },
    uTime: { value: 0 },
    uAspect: { value: 390 / 844 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform sampler2D tGlow;
    uniform float uGlow;
    uniform float uExposure;
    uniform vec3 uLift;
    uniform vec3 uGain;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uGrade;
    uniform float uVignette;
    uniform float uVigOn;
    uniform float uGrain;
    uniform float uGrainOn;
    uniform float uTime;
    uniform float uAspect;
    varying vec2 vUv;

    // --- ACES filmic, the same fit three.js applies
    vec3 rrtOdtFit(vec3 v) {
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }
    vec3 aces(vec3 color) {
      const mat3 inMat = mat3(
        0.59719, 0.07600, 0.02840,
        0.35458, 0.90834, 0.13383,
        0.04823, 0.01566, 0.83777);
      const mat3 outMat = mat3(
         1.60475, -0.10208, -0.00327,
        -0.53108,  1.10813, -0.07276,
        -0.07367, -0.00605,  1.07602);
      color *= uExposure / 0.6;
      color = inMat * color;
      color = rrtOdtFit(color);
      color = outMat * color;
      return clamp(color, 0.0, 1.0);
    }

    vec3 toSRGB(vec3 c) {
      return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
                 step(0.0031308, c));
    }

    float hash(vec2 p) {
      p = fract(p * vec2(443.897, 441.423));
      p += dot(p, p.yx + 19.19);
      return fract((p.x + p.y) * p.x);
    }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;

      // glow is added in linear HDR, before tone mapping, so highlights roll off through ACES
      if (uGlow > 0.0) c += texture2D(tGlow, vUv).rgb * uGlow;

      c = aces(c);
      c = toSRGB(c);

      if (uGrade > 0.5) {
        c = c * uGain + uLift * (1.0 - c);
        c = (c - 0.5) * uContrast + 0.5;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSaturation);
      }

      if (uVigOn > 0.5) {
        vec2 p = (vUv - 0.5) * vec2(1.0, 1.0 / max(0.001, uAspect));
        float d = length(p) * 1.42;
        c *= 1.0 - smoothstep(0.55, 1.05, d) * uVignette;
      }

      if (uGrainOn > 0.5) {
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        float w = smoothstep(0.0, 0.18, l) * (1.0 - smoothstep(0.75, 1.0, l));
        float n = hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5;
        c += n * uGrain * w;
      }

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`
};
