// THE WATCH — the render stack.
//
// One module owns the renderer, the post chain, the quality ladder and the numbers.
// Lanes attach through the extension points; nobody edits the chain.
//
//   import { RenderStack } from './js/render/stack.js';
//   const stack = new RenderStack(canvas, { scene, camera });
//   stack.setSize(cssW, cssH);
//   stack.beginFrame(); stack.update(dt); stack.render(dt, frameMs);
//
// The ladder, and why it is shaped this way:
//
//   high     dpr 2, depth AO, SMAA, full glow, 1024 soft shadows every frame   (desktop, or a
//            phone that proves it can afford it)
//   medium   dpr 2, MSAA 4x instead of AO+SMAA, cheap glow, shadows every 2nd   (the phone default)
//   low      dpr 1.5, MSAA 2x, no glow, 768 basic shadows every 3rd, fewer instances
//   minimal  dpr 1.25, no shadows at all, contact shadows keep the form readable, no glow
//
// Cuts happen in the order the performance lane measured: glow first, then shadows, then dpr,
// then instance counts. Nothing that is load-bearing for the look is dropped without a
// replacement: when shadows go, contact shadows come in, so objects still sit on the ground
// instead of floating.
//
// See docs/render-stack.md for the pass table, the measured cost of each pass and the numbers.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GlowPass } from './passes/bloom.js';
import { FilmShader } from './passes/film.js';
import { AOPass } from './passes/ao.js';
import { GradeShader, VignetteShader, GrainShader } from './passes/grade.js';
import { LOOK } from './theme-3d.js';

// Layer 1 is the "glows" layer: fires, muzzle flash, lit windows, embers, torches.
// Only objects on it feed the glow, so it never smears stone and sky into haze.
export const BLOOM_LAYER = 1;

// The four tiers are the performance contract, not a preference. Cut order is fixed and
// measured: bloom, then shadows, then pixels, then density. Never trade map size when the
// contract says trade the shadow itself (2048 -> 1024 buys 17ms, shadows off buys 217ms).
//
//   HIGH     dpr 2, shadow + bright + blurH + blurV + composite (6 passes), 1024 PCF, bloom at
//            half resolution. The real thing: flat shading, palette, modelled shadow, warm
//            practicals against the cold key.
//   MEDIUM   identical to HIGH minus bloom: scene + shadow + composite (3 passes). Not a
//            degraded look, the same look without the glow.
//   LOW      dpr 1.5, scene + composite (2 passes). The shadow pass goes, and the baked contact
//            shadow takes over so the form still reads.
//   MINIMAL  dpr 1, one pass: no composer at all, straight to the canvas, light and shadow
//            baked into the ground and the vertex colours.
export const TIERS = {
  high: {
    label: 'high', direct: false,
    dpr: 2.0, msaa: 4, shadows: 'soft', shadowMap: 1024, shadowEvery: 1,
    glow: true, glowScale: 0.5, glowIterations: 2,
    film: true, grade: true, vignette: true, grain: true,
    instances: 1.0, exposure: LOOK.light.exposure
  },
  medium: {
    label: 'medium', direct: false,
    dpr: 2.0, msaa: 4, shadows: 'soft', shadowMap: 1024, shadowEvery: 1,
    glow: false, glowScale: 0.4, glowIterations: 1,
    film: true, grade: true, vignette: true, grain: false,
    instances: 1.0, exposure: LOOK.light.exposure
  },
  low: {
    label: 'low', direct: false,
    dpr: 1.5, msaa: 2, shadows: 'off', shadowMap: 512, shadowEvery: 1,
    glow: false, glowScale: 0.35, glowIterations: 1,
    film: true, grade: true, vignette: true, grain: false,
    instances: 0.85, exposure: LOOK.light.exposure * 1.05
  },
  minimal: {
    label: 'minimal', direct: true,
    dpr: 1.0, msaa: 0, shadows: 'off', shadowMap: 256, shadowEvery: 1,
    glow: false, glowScale: 0.3, glowIterations: 1,
    film: false, grade: false, vignette: false, grain: false,
    instances: 0.7, exposure: LOOK.light.exposure * 1.1
  }
};
export const TIER_ORDER = ['minimal', 'low', 'medium', 'high'];

const SHADOW_TYPES = {
  soft: THREE.PCFSoftShadowMap,
  basic: THREE.PCFShadowMap,
  off: THREE.BasicShadowMap
};

function median(a) {
  if (!a.length) return 0;
  const s = a.slice().sort((x, y) => x - y);
  return s[s.length >> 1];
}

export class RenderStack {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.maxDpr = opts.maxDpr ?? 2;
    this.scene = opts.scene || new THREE.Scene();
    this.camera = opts.camera || new THREE.PerspectiveCamera(50, 1, 0.1, 420);
    this.hooks = { beforeRender: [], afterRender: [] };
    this.passes = new Map();
    this.frame = 0;
    this.time = 0;
    this.autoQuality = !opts.quality || opts.quality === 'auto';
    this.tierName = this.autoQuality ? (opts.startTier || 'medium') : opts.quality;
    this.floorTier = opts.floorTier || 'minimal';
    this.ceilingTier = opts.ceilingTier || 'high';
    this.budget = Object.assign({ down: 19.5, up: 13.0, warmup: 40, hold: 75 }, opts.budget);
    this._ms = [];
    this._lastTierChange = 0;
    this._shadowTick = 0;
    this.qualityHooks = [];
    this.perfLog = [];
    this.tierHistory = [];

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,          // AA is either MSAA on the composer targets or a pass, both measurable
      alpha: true,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance'
    });
    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;   // the film pass owns tone mapping
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = true;
    renderer.info.autoReset = false;
    renderer.setClearColor(0x04060d, 1);
    // IBL is off: at night any environment term lifts the shadow faces above the 0.55 ratio the
    // art lane set, and flattens the look. env.js can still produce a map; the theme decides.
    this.useEnvironment = LOOK.env ? LOOK.env.enabled : false;

    this.capabilities = {
      webgl2: renderer.capabilities.isWebGL2 !== false,
      maxTextureSize: renderer.capabilities.maxTextureSize,
      maxSamples: renderer.capabilities.maxSamples,
      floatLinear: !!renderer.extensions.get('OES_texture_float_linear'),
      timerQuery: !!renderer.extensions.get('EXT_disjoint_timer_query_webgl2')
    };

    this.width = 1;
    this.height = 1;
    this.pixelRatio = 1;

    // The light lane's shadow fit: half-size 28 units centred on (0, 0, -25), near 1, far 320.
    // The stack owns the envelope, so this is where a rig says where the envelope is.
    this.shadowFocus = opts.shadowFocus || { x: 0, z: -25, half: 28, near: 1, far: 320 };

    this._build();
    this.applyTier(this.tierName, { silent: true });
  }

  // ---------------------------------------------------------------- build

  _build() {
    const t = TIERS[this.tierName] || TIERS.medium;
    this._composerFor(t.msaa);

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.addPass('scene', { pass: this.renderPass, order: 0, cost: 'scene + shadow', locked: true });

    this.glowPass = new GlowPass(this.renderer, this.scene, this.camera, {
      layer: BLOOM_LAYER, scale: t.glowScale, iterations: t.glowIterations
    });
    this.addPass('glow', { pass: this.glowPass, order: 20, cost: 'glow layer @ half res, 3 draws' });

    this.aoPass = new AOPass(this.camera, { samples: 10, radius: 0.55, intensity: 1.0 });
    this.addPass('ao', { pass: this.aoPass, order: 10, cost: 'full-res depth taps' });

    this.smaaPass = new SMAAPass();
    this.addPass('smaa', { pass: this.smaaPass, order: 30, cost: 'full-res 3 tap' });
    // both are opt-in: the six-pass contract has no room for them
    this.setPass('ao', false);
    this.setPass('smaa', false);

    // film: one composite by default (tone map + grade + vignette + grain)
    this.filmPass = new ShaderPass(FilmShader);
    this.addPass('film', { pass: this.filmPass, order: 50, cost: 'one full-res composite', locked: true });

    // the split version, used when the budget is not the constraint
    this.gradePass = new ShaderPass(GradeShader);
    this.gradePass.uniforms.uLift.value.setRGB(LOOK.grade.lift[0], LOOK.grade.lift[1], LOOK.grade.lift[2]);
    this.gradePass.uniforms.uGain.value.setRGB(LOOK.grade.gain[0], LOOK.grade.gain[1], LOOK.grade.gain[2]);
    this.gradePass.uniforms.uContrast.value = LOOK.grade.contrast;
    this.gradePass.uniforms.uSaturation.value = LOOK.grade.saturation;
    this.addPass('grade', { pass: this.gradePass, order: 51, cost: 'full-res' });

    this.vignettePass = new ShaderPass(VignetteShader);
    this.vignettePass.uniforms.uAmount.value = LOOK.grade.vignette;
    this.addPass('vignette', { pass: this.vignettePass, order: 52, cost: 'full-res' });

    this.grainPass = new ShaderPass(GrainShader);
    this.grainPass.uniforms.uAmount.value = LOOK.grade.grain;
    this.addPass('grain', { pass: this.grainPass, order: 53, cost: 'full-res' });

    // kept for the case where the film pass is switched off entirely
    this.outputPass = new OutputPass();
    this.addPass('output', { pass: this.outputPass, order: 60, cost: 'full-res tone map' });

    this._assemble();
  }

  _composerFor(msaa) {
    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: Math.min(msaa || 0, this.renderer.capabilities.maxSamples || 0),
      depthBuffer: true,
      stencilBuffer: false
    });
    if (this.composer) {
      this.composer.renderTarget1.dispose();
      this.composer.renderTarget2.dispose();
      this.composer.renderTarget1 = rt;
      this.composer.renderTarget2 = rt.clone();
      this._assemble();
    } else {
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.renderToScreen = true;
    }
    this.msaa = msaa;
    if (this.width > 1) this.setSize(this.width, this.height);
  }

  _assemble() {
    if (!this.composer) return;
    this.composer.passes.length = 0;
    const list = [...this.passes.values()].sort((a, b) => a.order - b.order);
    for (const p of list) this.composer.addPass(p.pass);
    this._order = list;
  }

  /** Add a named pass. Any lane can add one; the chain sorts itself by `order`. */
  addPass(name, { pass, order = 60, cost = '', tier = 'medium', locked = false }) {
    this.passes.set(name, { name, pass, order, cost, tier, locked });
    if (this.composer) this._assemble();
    return pass;
  }

  /** Switch one named pass on or off. Locked passes (scene, film) refuse to go dark. */
  setPass(name, on) {
    const e = this.passes.get(name);
    if (!e) return false;
    if (e.locked && !on) return false;
    e.pass.enabled = !!on;
    return true;
  }

  passEnabled(name) {
    const e = this.passes.get(name);
    return !!(e && e.pass.enabled);
  }

  /** Turn one part of the film composite off on its own, and measure what it cost. */
  setFilm(part, on) {
    const u = this.filmPass.uniforms;
    if (part === 'grade') u.uGrade.value = on ? 1 : 0;
    else if (part === 'vignette') u.uVigOn.value = on ? 1 : 0;
    else if (part === 'grain') u.uGrainOn.value = on ? 1 : 0;
    else return false;
    return true;
  }

  /** Install the three film effects as separate passes (desktop), or back to one composite. */
  useSplitFilm(split) {
    this.splitFilm = !!split;
    this.setPass('film', !split);
    this.setPass('grade', split);
    this.setPass('vignette', split);
    this.setPass('grain', split);
    this.setPass('output', split);      // split mode needs the tone map/encode pass back
  }

  passTable() {
    return [...this.passes.values()].sort((a, b) => a.order - b.order).map(e => ({
      name: e.name, order: e.order, on: !!e.pass.enabled, cost: e.cost
    }));
  }

  /** Swap the camera mid-flight. Nothing is rebuilt: scene, passes and instances stay put. */
  setCamera(cam) {
    this.camera = cam;
    if (this.renderPass) this.renderPass.camera = cam;
    if (this.glowPass) this.glowPass.camera = cam;
    if (this.aoPass) this.aoPass.camera = cam;
    cam.aspect = this.width / this.height;
    cam.updateProjectionMatrix();
    return cam;
  }

  // ---------------------------------------------------------------- size

  setSize(cssW, cssH) {
    this.width = Math.max(1, Math.round(cssW));
    this.height = Math.max(1, Math.round(cssH));
    const t = TIERS[this.tierName];
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.maxDpr, t.dpr);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(this.width, this.height);
    this.glowPass.setSize(this.width * this.pixelRatio, this.height * this.pixelRatio);
    this.aoPass.setSize(this.width * this.pixelRatio, this.height * this.pixelRatio);
    if (this.filmPass) {
      this.filmPass.uniforms.uAspect.value = this.width / this.height;
      this.filmPass.uniforms.uGlow.value = this.passEnabled('glow') ? LOOK.bloom.strength : 0;
      this.filmPass.uniforms.tGlow.value = this.glowPass.texture;
    }
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this._attachDepth();
  }

  _attachDepth() {
    // depth is only sampled by the AO pass, and a multisampled target cannot provide it
    if (!this.aoPass || !this.passEnabled('ao')) return;
    const w = Math.max(1, Math.round(this.width * this.pixelRatio));
    const h = Math.max(1, Math.round(this.height * this.pixelRatio));
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (!rt) continue;
      if (rt.depthTexture && rt.depthTexture.image.width === w && rt.depthTexture.image.height === h) continue;
      rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      rt.depthTexture.format = THREE.DepthFormat;
      rt.depthTexture.minFilter = THREE.NearestFilter;
      rt.depthTexture.magFilter = THREE.NearestFilter;
    }
  }

  // ---------------------------------------------------------------- quality

  applyTier(name, { silent = false } = {}) {
    const t = TIERS[name];
    if (!t) return;
    const prev = this.tierName;
    this.tierName = name;
    const r = this.renderer;
    r.shadowMap.enabled = t.shadows !== 'off';
    r.shadowMap.type = SHADOW_TYPES[t.shadows] || THREE.PCFSoftShadowMap;
    this.shadowEvery = t.shadowEvery;
    this.shadowMapSize = t.shadowMap;

    const needMsaa = t.msaa !== this.msaa;
    // AO and SMAA are not in the six-pass contract: they stay available, off by default, for
    // whoever wants to spend the budget. See docs/render-stack.md for their measured cost.
    this.setPass('glow', t.glow);
    this.setPass('film', t.film && !this.splitFilm);
    this.setPass('grade', t.film && this.splitFilm);
    this.setPass('vignette', t.film && this.splitFilm && t.vignette);
    this.setPass('grain', t.film && this.splitFilm && t.grain);
    this.setPass('output', !t.film || this.splitFilm);
    if (t.film) {
      this.setFilm('grade', t.grade);
      this.setFilm('vignette', t.vignette);
      this.setFilm('grain', t.grain);
      this.filmPass.uniforms.uExposure.value = t.exposure;
    }
    this.glowPass.setResolutionScale(t.glowScale);
    this.glowPass.iterations = t.glowIterations;
    this.direct = !!t.direct;
    // Tone mapping belongs to the chain, never to the renderer: a renderer-level ACES on top of
    // the film pass double-tones, and at these light levels that is how a night frame goes black.
    // MINIMAL has no composite pass, so it uses no tone curve at all: the baked vertex colours
    // are already display-referred and only need the sRGB encode.
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = t.exposure;

    if (needMsaa) this._composerFor(t.msaa);
    if (this.width > 1) this.setSize(this.width, this.height);

    if (!silent) {
      this.scene.traverse(o => {
        const m = o.material;
        if (!m) return;
        (Array.isArray(m) ? m : [m]).forEach(mm => { mm.needsUpdate = true; });
      });
      this.tierHistory.push({ frame: this.frame, from: prev, to: name, ms: +this.medianMs().toFixed(1) });
      for (const fn of this.qualityHooks) fn(t, name);
    }
    return t;
  }

  onQuality(fn) {
    this.qualityHooks.push(fn);
    fn(TIERS[this.tierName], this.tierName);
    return () => { this.qualityHooks = this.qualityHooks.filter(f => f !== fn); };
  }

  /** Perf lane: pin the tier and stop the governor. Pass null to hand it back. */
  lockTier(name) {
    if (name && TIERS[name]) {
      this.autoQuality = false;
      this.applyTier(name);
    } else {
      this.autoQuality = true;
    }
  }

  stepDown() {
    const i = TIER_ORDER.indexOf(this.tierName);
    if (i <= TIER_ORDER.indexOf(this.floorTier)) return false;
    this.applyTier(TIER_ORDER[i - 1]);
    this._lastTierChange = this.frame;
    return true;
  }

  stepUp() {
    const i = TIER_ORDER.indexOf(this.tierName);
    if (i >= TIER_ORDER.indexOf(this.ceilingTier)) return false;
    this.applyTier(TIER_ORDER[i + 1]);
    this._lastTierChange = this.frame;
    return true;
  }

  // ---------------------------------------------------------------- frame

  beginFrame() {
    this.renderer.info.reset();
  }

  update(dt) {
    this.time += dt;
    this.frame++;
    if (this.filmPass) {
      this.filmPass.uniforms.uTime.value = this.time;
      if (this.splitFilm) this.grainPass.uniforms.uTime.value = this.time;
    }
    for (const fn of this.hooks.beforeRender) fn(dt, this);
  }

  render(dt, frameMs) {
    const r = this.renderer;
    const wantShadow = r.shadowMap.enabled && (this.frame % Math.max(1, this.shadowEvery) === 0);
    r.shadowMap.autoUpdate = wantShadow;

    if (this.direct) {
      // MINIMAL: one pass. No composer, no composite: the renderer tone maps and encodes.
      r.setRenderTarget(null);
      r.render(this.scene, this.camera);
    } else {
      this.composer.render(dt);
    }
    for (const fn of this.hooks.afterRender) fn(dt, this);

    if (frameMs !== undefined) this._sample(frameMs);
  }

  _sample(ms) {
    this._ms.push(ms);
    if (this._ms.length > 120) this._ms.shift();
    if (this.perfLog.length < 40000) this.perfLog.push(ms);
    if (this.frame < this.budget.warmup || this._ms.length < 40) return;
    if (!this.autoQuality) return;
    if (this.frame - this._lastTierChange < this.budget.hold) return;
    const med = median(this._ms.slice(-60));
    if (med > this.budget.down) this.stepDown();
    else if (med < this.budget.up && this.frame - this._lastTierChange > this.budget.hold * 6) this.stepUp();
  }

  // ---------------------------------------------------------------- numbers

  medianMs(n = 60) { return median(this._ms.slice(-n)); }

  stats() {
    const info = this.renderer.info;
    const ms = this.medianMs();
    const samples = this._ms.slice(-90);
    const sorted = samples.slice().sort((a, b) => a - b);
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      points: info.render.points,
      lines: info.render.lines,
      programs: (info.programs || []).length,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      ms: +ms.toFixed(2),
      p95: sorted.length ? +sorted[Math.floor(sorted.length * 0.95)].toFixed(2) : 0,
      fps: ms > 0 ? +(1000 / ms).toFixed(1) : 0,
      dpr: this.pixelRatio,
      msaa: this.msaa || 0,
      size: [this.width, this.height],
      drawSize: [Math.round(this.width * this.pixelRatio), Math.round(this.height * this.pixelRatio)],
      tier: this.tierName,
      auto: this.autoQuality,
      shadow: this.renderer.shadowMap.enabled ? this.shadowMapSize : 0,
      passes: [...this.passes.values()].filter(e => e.pass.enabled).sort((a, b) => a.order - b.order).map(e => e.name),
      targets: this.direct ? 1 : (2 + (this.passEnabled('glow') ? 2 : 0)),
      direct: !!this.direct,
      lights: this.scene ? this.scene.children.filter(o => o.isLight).length + this._childLights() : 0
    };
  }

  _childLights() {
    let n = 0;
    if (this.scene) this.scene.traverse(o => { if (o.isLight) n++; });
    return n;
  }

  dispose() {
    this.composer.passes.length = 0;
    for (const e of this.passes.values()) if (e.pass.dispose) e.pass.dispose();
    this.passes.clear();
    this.renderer.dispose();
  }
}

// ---------------------------------------------------------------- light convention
//
// Light colours are normalised to unit luminance, so an intensity is a fraction of the material
// value the light delivers rather than a raw multiplier. A tinted light at intensity 1.0
// delivers 1.0 of value in its own hue; #8fa6bd at 0.85 delivers 0.85, not 0.074. Any lane that
// adds a light to this stack uses normaliseLightColor() and nothing else, or the next frame
// will be black and we will debug it twice.
export function normaliseLightColor(hex) {
  const c = new THREE.Color(hex);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (lum > 1e-4) c.multiplyScalar(1 / lum);
  return c;
}

// ---------------------------------------------------------------- shadow fitting
//
// Fit the shadow camera to the ground the player can actually see. With an orthographic view
// that region is a parallelogram: four corners from the screen, lifted to a small height range.
// Fitting to that instead of to the whole frustum is the difference between a 1024 map covering
// 15 metres and a 1024 map covering 500, which is the difference between a shadow you can read
// and a grey smear.
export function fitShadowToFocus(light, focus, { pad = 1.0 } = {}) {
  if (!light || !light.shadow || !light.shadow.camera || !focus) return;
  const sc = light.shadow.camera;
  const h = focus.half;
  sc.left = -h;
  sc.right = h;
  sc.top = h;
  sc.bottom = -h;
  sc.near = focus.near ?? 1;
  sc.far = focus.far ?? 320;
  sc.updateProjectionMatrix();
  // put the shadow camera over the focus point, along the light's own direction
  light.target.position.set(focus.x, 0, focus.z);
  light.target.updateMatrixWorld();
  const dir = new THREE.Vector3().subVectors(light.target.position, light.position).normalize();
  light.position.copy(light.target.position).addScaledVector(dir, -60);
  light.updateMatrixWorld();
  light.shadow.needsUpdate = true;
  return { half: h, map: sc.mapSize ? sc.mapSize.x : 1024 };
}

export function fitShadowToRegion(light, points, { pad = 1.04, snap = true, height = 7 } = {}) {
  if (!light || !light.shadow || !light.shadow.camera) return;
  light.updateMatrixWorld();
  const lightInv = new THREE.Matrix4().copy(light.matrixWorld).invert();
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const tmp = new THREE.Vector3();
  for (const p of points) {
    for (const y of [0, height]) {
      tmp.set(p.x, (p.y || 0) + y, p.z).applyMatrix4(lightInv);
      min.min(tmp); max.max(tmp);
    }
  }
  if (!isFinite(min.x)) return;

  const sc = light.shadow.camera;
  const sizeX = Math.max(2, (max.x - min.x) * pad);
  const sizeY = Math.max(2, (max.y - min.y) * pad);
  const cx = (max.x + min.x) / 2;
  const cy = (max.y + min.y) / 2;
  const mapSize = sc.mapSize ? sc.mapSize.x : 1024;
  const texelX = sizeX / mapSize;
  const texelY = sizeY / mapSize;
  const sx = snap ? Math.round(cx / texelX) * texelX : cx;
  const sy = snap ? Math.round(cy / texelY) * texelY : cy;

  sc.left = sx - sizeX / 2;
  sc.right = sx + sizeX / 2;
  sc.top = sy + sizeY / 2;
  sc.bottom = sy - sizeY / 2;
  sc.near = 0.5;
  sc.far = Math.max(20, (max.z - min.z) + 40);
  sc.updateProjectionMatrix();
  light.shadow.needsUpdate = true;
  return { sizeX, sizeY, texel: texelX };
}

// ---------------------------------------------------------------- shadow fitting (frustum)
//
// Fit the shadow camera to what the eye can actually see instead of to the whole world. With an
// orthographic view this is almost a copy of the frustum, which is why there is budget to spend
// on map size instead of cascades. Snapping the box to the texel grid stops the edges crawling
// when the camera pans.
export function fitShadowToView(light, camera, { pad = 1.06, maxFar = 260, snap = true } = {}) {
  if (!light || !light.shadow || !light.shadow.camera) return;
  const cam = camera;
  cam.updateMatrixWorld();
  const inv = new THREE.Matrix4().copy(cam.matrixWorld).invert();
  const proj = cam.projectionMatrix;
  const invProj = new THREE.Matrix4().copy(proj).invert();
  const pts = [];
  for (let xi = 0; xi < 2; xi++) {
    for (let yi = 0; yi < 2; yi++) {
      for (let zi = 0; zi < 2; zi++) {
        const v = new THREE.Vector3(xi ? 1 : -1, yi ? 1 : -1, zi ? 1 : -1);
        v.applyMatrix4(invProj);
        v.applyMatrix4(inv);
        pts.push(v);
      }
    }
  }

  light.updateMatrixWorld();
  const lightInv = new THREE.Matrix4().copy(light.matrixWorld).invert();
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const tmp = new THREE.Vector3();
  for (const p of pts) {
    tmp.copy(p).applyMatrix4(lightInv);
    min.min(tmp); max.max(tmp);
  }
  if (!isFinite(min.x) || !isFinite(max.x)) return;

  const sc = light.shadow.camera;
  const sizeX = Math.max(2, (max.x - min.x) * pad);
  const sizeY = Math.max(2, (max.y - min.y) * pad);
  const cx = (max.x + min.x) / 2;
  const cy = (max.y + min.y) / 2;
  const mapSize = sc.mapSize ? sc.mapSize.x : 1024;
  const texelX = sizeX / mapSize;
  const texelY = sizeY / mapSize;
  const sx = snap ? Math.round(cx / texelX) * texelX : cx;
  const sy = snap ? Math.round(cy / texelY) * texelY : cy;

  sc.left = sx - sizeX / 2;
  sc.right = sx + sizeX / 2;
  sc.top = sy + sizeY / 2;
  sc.bottom = sy - sizeY / 2;
  sc.near = Math.max(0.5, -max.z - 40);
  sc.far = Math.min(maxFar, Math.max(10, -min.z + 40));
  sc.updateProjectionMatrix();
  light.shadow.needsUpdate = true;
  return { sizeX, sizeY, texel: texelX };
}
