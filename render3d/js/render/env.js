// Night sky and the environment map.
//
// The environment is generated once, from the scene itself: a cube camera at eye height
// catches the sky gradient, the fires and the village lights, and PMREM turns that into the
// prefiltered map every PBR material samples. Metal and wet stone then respond to the warm
// fires instead of reading flat. One capture, no HDRI to download, nothing to keep in sync.
import * as THREE from 'three';

const SKY_VERT = /* glsl */`
  varying vec3 vWorld;
  void main() {
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const SKY_FRAG = /* glsl */`
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uGlowDir;
  uniform float uGlowPower;
  uniform float uStars;
  varying vec3 vWorld;

  float hash21(vec2 p) {
    p = fract(p * vec2(443.897, 441.423));
    p += dot(p, p.yx + 19.19);
    return fract((p.x + p.y) * p.x);
  }

  // stars live in the sky shader: one program, one draw call, no separate Points system
  float starField(vec3 d) {
    if (d.y < 0.02) return 0.0;
    vec2 uv = vec2(atan(d.z, d.x) * 0.1591549, d.y * 1.35);
    vec2 cell = floor(uv * 220.0);
    float h = hash21(cell);
    if (h < 0.9955) return 0.0;
    vec2 f = fract(uv * 220.0) - 0.5;
    float s = smoothstep(0.34, 0.0, length(f));
    return s * (0.35 + 0.65 * hash21(cell + 7.7)) * smoothstep(0.02, 0.35, d.y);
  }

  void main() {
    vec3 d = normalize(vWorld);
    float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
    float t = pow(clamp(d.y, 0.0, 1.0), 0.55);
    vec3 c = mix(uHorizon, uZenith, t);
    // a band of warm haze sitting on the horizon where the fires are
    float band = exp(-pow(max(0.0, d.y) * 9.0, 2.0));
    float dir = pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(uGlowDir))), uGlowPower);
    c += uGlow * band * (0.35 + 0.65 * dir);
    // below the horizon fades to the ground haze
    c = mix(c * 0.55, c, smoothstep(-0.25, 0.02, d.y));
    c += vec3(0.80, 0.87, 1.0) * starField(d) * uStars;
    gl_FragColor = vec4(c, 1.0);
  }`;

export function createSky(palette = {}) {
  const geo = new THREE.SphereGeometry(320, 32, 20);
  const mat = new THREE.ShaderMaterial({
    name: 'NightSky',
    uniforms: {
      uZenith: { value: new THREE.Color(palette.zenith || 0x05070f) },
      uHorizon: { value: new THREE.Color(palette.horizon || 0x0e1c30) },
      uGlow: { value: new THREE.Color(palette.glow || 0x3a2413) },
      uGlowDir: { value: new THREE.Vector3(0, 0, -1) },
      uGlowPower: { value: 2.2 },
      uStars: { value: 0.9 }
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return mesh;
}

/** A handful of stars, as one Points draw call. Deterministic. */
export function createStars(count = 260, radius = 300) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  let s = 1234567;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < count; i++) {
    const u = rnd(), v = rnd() * 0.62 + 0.06;   // keep them above the horizon
    const theta = u * Math.PI * 2;
    const phi = Math.acos(1 - v);
    pos[i * 3] = Math.sin(phi) * Math.cos(theta) * radius;
    pos[i * 3 + 1] = Math.cos(phi) * radius * 0.9 + 20;
    pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * radius;
    size[i] = 0.6 + rnd() * 1.6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    name: 'Stars',
    uniforms: { uOpacity: { value: 0.85 } },
    vertexShader: /* glsl */`
      attribute float aSize;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * 1.6;
        vA = clamp(aSize / 2.2, 0.15, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity;
      varying float vA;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = smoothstep(0.5, 0.05, length(p));
        gl_FragColor = vec4(vec3(0.80, 0.87, 1.0), d * vA * uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = 'stars';
  pts.frustumCulled = false;
  pts.renderOrder = -999;
  return pts;
}

/**
 * Capture the scene into a PMREM environment map. Call once, after the world is built.
 * `toneMapping` is switched off for the capture so the map holds linear radiance.
 */
export function captureEnvironment(renderer, scene, { position = new THREE.Vector3(0, 6, 0), size = 128 } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  const cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.5, 500, cubeRT);
  cubeCam.position.copy(position);

  const prevTone = renderer.toneMapping;
  const prevTarget = renderer.getRenderTarget();
  renderer.toneMapping = THREE.NoToneMapping;
  scene.add(cubeCam);
  cubeCam.update(renderer, scene);
  scene.remove(cubeCam);
  renderer.toneMapping = prevTone;
  renderer.setRenderTarget(prevTarget);

  const env = pmrem.fromCubemap(cubeRT.texture);
  cubeRT.dispose();
  pmrem.dispose();
  return env.texture;
}

/** Fallback when there is no scene to capture yet: a painted equirectangular night sky. */
export function environmentFromCanvas(renderer, palette = {}) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, palette.zenith || '#05070f');
  grad.addColorStop(0.42, palette.horizon || '#0e1c30');
  grad.addColorStop(0.52, '#1b2a3d');
  grad.addColorStop(0.56, '#0a1018');
  grad.addColorStop(1.0, '#05070a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  // a warm smear where the fires sit
  const warm = g.createRadialGradient(256, 130, 4, 256, 130, 150);
  warm.addColorStop(0, 'rgba(255,150,70,0.55)');
  warm.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = warm;
  g.fillRect(0, 90, 512, 90);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex);
  pmrem.dispose();
  tex.dispose();
  return env.texture;
}
