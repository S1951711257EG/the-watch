// three.js render layer. The simulation stays in 2D screen space (entities/aim/game);
// this module turns those coordinates into a lit, fogged 3D world and draws it.
import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect,
  NoiseEffect, ChromaticAberrationEffect, HueSaturationEffect, BlendFunction
} from 'postprocessing';

const W3 = { ready: false, three: THREE };

function rnd(seed) { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; }

// ---------- fallback textures (used when assets/<slot>.png is absent) ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function glowTex(color, inner) {
  return canvasTex(128, 128, (g) => {
    const rad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rad.addColorStop(0, inner || 'rgba(255,220,170,1)');
    rad.addColorStop(0.35, color);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rad; g.fillRect(0, 0, 128, 128);
  });
}

function raiderTex() {
  return canvasTex(96, 192, (g) => {
    g.fillStyle = '#04060a';
    g.beginPath(); g.arc(48, 34, 15, 0, 6.283); g.fill();
    g.beginPath();
    g.moveTo(30, 52); g.lineTo(66, 52); g.lineTo(60, 130); g.lineTo(36, 130); g.closePath(); g.fill();
    g.lineWidth = 9; g.strokeStyle = '#04060a'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(34, 66); g.lineTo(18, 96); g.moveTo(62, 66); g.lineTo(80, 44); g.stroke();
    g.beginPath(); g.moveTo(40, 130); g.lineTo(34, 176); g.moveTo(56, 130); g.lineTo(64, 176); g.stroke();
  });
}

function houseTex(lit) {
  return canvasTex(160, 160, (g) => {
    g.fillStyle = '#0a1626';
    g.fillRect(24, 62, 112, 86);
    g.fillStyle = '#0e1d31';
    g.beginPath(); g.moveTo(14, 64); g.lineTo(80, 14); g.lineTo(146, 64); g.closePath(); g.fill();
    if (lit) {
      g.fillStyle = 'rgba(240,169,74,0.95)';
      g.fillRect(48, 86, 16, 22); g.fillRect(96, 86, 16, 22);
    }
  });
}

function plateTex(kind) {
  return canvasTex(64, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    if (kind === 'pass') { grad.addColorStop(0, '#0a1728'); grad.addColorStop(1, '#070e1b'); }
    else { grad.addColorStop(0, '#03050b'); grad.addColorStop(1, '#0d1d33'); }
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}

const FALLBACK = {};
function tex(slot) {
  if (FALLBACK[slot]) return FALLBACK[slot];
  if (window.ART && ART.texture) {
    const t = ART.texture(slot);
    if (t) { FALLBACK[slot] = t; return t; }
  }
  let t = null;
  if (slot === 'raider') t = raiderTex();
  else if (slot === 'house') t = houseTex(true);
  else if (slot === 'houseDark') t = houseTex(false);
  else if (slot === 'houseBurning') t = houseTex(false);
  else if (slot === 'fire') t = glowTex('rgba(255,150,60,0.65)');
  else if (slot === 'cartridge') t = canvasTex(32, 64, (g) => {
    g.fillStyle = '#c9973f'; g.fillRect(8, 18, 16, 34);
    g.fillStyle = '#8a6526'; g.fillRect(8, 44, 16, 8);
    g.fillStyle = '#3a2a12';
    g.beginPath(); g.moveTo(10, 18); g.lineTo(22, 18); g.lineTo(19, 4); g.lineTo(13, 4); g.closePath(); g.fill();
  });
  if (t) { FALLBACK[slot] = t; }
  return t;
}

// ---------- build ----------
function build() {
  const theme = window.THEME || {};
  const pal = theme.palette || {};
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(new THREE.Color(pal.fog || '#04070d').getHex(), 0.0012);
  scene.background = new THREE.Color('#050a14');

  const CAM = theme.camera || { fov: 20, height: 10, horizon: 0.372, near: 0.05, far: 4000 };
  const camera = new THREE.PerspectiveCamera(CAM.fov, 1, CAM.near, CAM.far);
  const fovRad = CAM.fov * Math.PI / 180;
  const pitch = (0.5 - CAM.horizon) * fovRad;          // down-tilt that puts the horizon at `horizon`
  camera.position.set(0, CAM.height, 0);
  camera.rotation.set(-pitch, 0, 0);
  // ground distance for a screen fraction, from the same rig
  const distAt = (y) => {
    const ang = pitch + (y - 0.5) * fovRad;
    if (ang <= 0.001) return CAM.far;
    return Math.min(CAM.far, CAM.height / Math.tan(ang));
  };
  W3.distAt = distAt; W3.pitch = pitch; W3.fovRad = fovRad; W3.CAM = CAM;

  // lights: low ambient + cold sky + a moon term. Point lights are capped in frame().
  scene.add(camera);
  scene.add(new THREE.AmbientLight(0x1a2534, 0.75));
  const hemi = new THREE.HemisphereLight(0x223a55, 0x04060a, 0.55);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x9fc4e8, 0.55);
  moon.position.set(-14, 18, 6);
  scene.add(moon);

  // ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(3000, 3000, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x05090f, roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // the pass: a long strip with soft edges, brighter than the ground
  const passTex = canvasTex(256, 512, (g, w, h) => {
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(20,40,64,0)');
    v.addColorStop(0.45, 'rgba(22,46,74,0.55)');
    v.addColorStop(1, 'rgba(26,54,86,0.85)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    const hz = g.createLinearGradient(0, 0, w, 0);
    hz.addColorStop(0, 'rgba(0,0,0,1)');
    hz.addColorStop(0.22, 'rgba(0,0,0,0)');
    hz.addColorStop(0.78, 'rgba(0,0,0,0)');
    hz.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = hz; g.fillRect(0, 0, w, h);
  });
  const pass = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 1400),
    new THREE.MeshBasicMaterial({ map: passTex, transparent: true, depthWrite: false, opacity: 0.85 })
  );
  pass.rotation.x = -Math.PI / 2;
  pass.position.set(0, 0.04, -520);
  scene.add(pass);

  // far ridges: three silhouette plates in fog
  const ridgeGeo = (seed, amp, base) => {
    const r = rnd(seed);
    const shape = new THREE.Shape();
    shape.moveTo(-1400, base);
    for (let x = -1400; x <= 1400; x += 24) {
      shape.lineTo(x, base + Math.sin(x * 0.03 + r() * 0.4) * amp + Math.sin(x * 0.11) * amp * 0.35);
    }
    shape.lineTo(1400, base);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  };
  [[2.6, 34, -20, 0x081120], [2.0, 46, -28, 0x0a1526], [1.45, 58, -34, 0x0c1a2c]].forEach(([k, amp, base, col]) => {
    const z = -900 * k;
    const m = new THREE.Mesh(ridgeGeo(z, amp, base), new THREE.MeshBasicMaterial({ color: col, fog: true }));
    m.position.set(0, 0, z);
    scene.add(m);
  });

  // treeline: instanced cones
  const treeGeo = new THREE.ConeGeometry(14, 70, 5);
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x04070c, roughness: 1 });
  const TREES = 110;
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, TREES);
  const rr = rnd(7);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < TREES; i++) {
    dummy.position.set((rr() - 0.5) * 2400, 7.0, -880 - rr() * 120);
    const s = 0.6 + rr() * 0.8;
    dummy.scale.set(s, s, s);
    dummy.rotation.y = rr() * 3;
    dummy.updateMatrix();
    trees.setMatrixAt(i, dummy.matrix);
  }
  scene.add(trees);

  // town: houses with emissive windows
  const houses = [];
  const winMat = new THREE.MeshBasicMaterial({ color: 0xf0a94a });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 2.0), new THREE.MeshStandardMaterial({ color: 0x0b1626, roughness: 1 }));
    body.position.y = 0.85;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.2, 4), new THREE.MeshStandardMaterial({ color: 0x0e1d31, roughness: 1 }));
    roof.position.y = 2.3; roof.rotation.y = Math.PI / 4;
    g.add(roof);
    const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.44), winMat);
    w1.position.set(-0.6, 0.95, 1.01); g.add(w1);
    const w2 = w1.clone(); w2.position.x = 0.6; g.add(w2);
    g.position.set((i - 4) * 3.6, 0, -100);
    scene.add(g);
    houses.push({ group: g, wins: [w1, w2] });
  }

  // sill, cartridges, bell, rifle
  const sill = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.16, 2.6), new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 1 }));
  sill.position.set(0, -0.78, -2.3);
  camera.add(sill);

  const brass = new THREE.MeshStandardMaterial({ color: 0xc9973f, roughness: 0.45, metalness: 0.6, emissive: 0x2a1c08, emissiveIntensity: 0.6 });
  const carts = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 8), brass);
    c.rotation.z = Math.PI / 2;
    c.position.set(-0.62 + i * 0.115, -0.56, -2.05);
    camera.add(c);
    carts.push(c);
  }

  const bellMat = new THREE.MeshStandardMaterial({ color: 0xb98f4d, roughness: 0.35, metalness: 0.8, emissive: 0x140d04, emissiveIntensity: 1 });
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 12, 1, true), bellMat);
  bell.position.set(-0.74, -0.50, -2.0);
  camera.add(bell);

  const rifleMat = new THREE.MeshStandardMaterial({ color: 0x0b0f16, roughness: 0.6, metalness: 0.4 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 2.6, 8), rifleMat);
  barrel.position.set(-0.30, -0.44, -1.7);
  barrel.rotation.set(Math.PI / 2 - 0.06, 0, -0.40);
  camera.add(barrel);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.10, 0.15), new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 0.85 }));
  stock.position.set(-0.78, -0.56, -1.9);
  stock.rotation.z = -0.28;
  camera.add(stock);

  // pools
  const raiders = [], fires = [], sites = [];
  for (let i = 0; i < 24; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('raider'), transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s); raiders.push(s);
  }
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('fire'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.visible = false; scene.add(s); fires.push(s);
  }
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('fire'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x9fc4e8 }));
    s.visible = false; scene.add(s); sites.push(s);
  }

  // torch lights, capped
  const torches = [];
  const LIGHT_CAP = 4;
  for (let i = 0; i < LIGHT_CAP; i++) {
    const l = new THREE.PointLight(0xffa64a, 0, 26, 2);
    scene.add(l); torches.push(l);
  }

  // built defenses: small meshes, created on demand
  const defGroups = [];
  function defMesh(type) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b563a, roughness: 0.9 });
    if (type === 'stake') {
      for (let i = -1; i <= 1; i++) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 5), wood);
        st.position.set(i * 0.55, 0.72, 0); st.rotation.z = -0.45; g.add(st);
      }
    } else if (type === 'trench') {
      const pit = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 1.2), new THREE.MeshStandardMaterial({ color: 0x02040a, roughness: 1 }));
      pit.position.y = 0.25; g.add(pit);
    } else {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 6), wood);
      post.position.y = 0.7; g.add(post);
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 10, 1, true), bellMat);
      b.position.y = 1.5; g.add(b);
    }
    g.visible = false;
    scene.add(g);
    defGroups.push(g);
    return g;
  }

  // film pass: bloom on warm sources, vignette, grain, slight chromatic edge, tone map.
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const post = (window.THEME && THEME.post) || {};
  const bloom = new BloomEffect({
    intensity: post.bloomIntensity ?? 0.9,
    luminanceThreshold: post.bloomThreshold ?? 0.62,
    luminanceSmoothing: 0.22,
    mipmapBlur: true,
    radius: 0.62
  });
  const vignette = new VignetteEffect({ offset: post.vignetteOffset ?? 0.30, darkness: post.vignetteDarkness ?? 0.70 });
  const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: true });
  noise.blendMode.opacity.value = post.grain ?? 0.22;
  const chroma = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0009, 0.0009), radialModulation: true, modulationOffset: 0.32 });
  const hueSat = new HueSaturationEffect({ hue: 0, saturation: 0 });
  composer.addPass(new EffectPass(camera, bloom, vignette, noise, chroma, hueSat));
  W3.composer = composer; W3.post = { bloom, vignette, noise, chroma, hueSat };
  W3.defMesh = defMesh; W3.defGroups = defGroups;

  W3.scene = scene; W3.camera = camera; W3.renderer = renderer;
  W3.houses = houses; W3.carts = carts; W3.bell = bell; W3.raiders = raiders;
  W3.fires = fires; W3.sites = sites; W3.torches = torches; W3.LIGHT_CAP = LIGHT_CAP;
  W3.ray = new THREE.Raycaster();
  W3.ndc = new THREE.Vector2();
  W3.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  W3.ready = true;
}

// screen fraction -> ground point
function groundAt(nx, ny) {
  const { camera, ray, ndc, plane } = W3;
  ndc.set(nx * 2 - 1, -(ny * 2 - 1));
  camera.updateMatrixWorld(true);
  ray.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  const hit = ray.ray.intersectPlane(plane, p);
  if (!hit) return null;
  const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
  if (d > 900) { const k = 900 / d; p.x = camera.position.x + (p.x - camera.position.x) * k; p.z = camera.position.z + (p.z - camera.position.z) * k; }
  return p;
}

function resize(w, h) {
  if (!W3.ready) return;
  W3.renderer.setSize(w, h, false);
  W3.camera.aspect = w / h;
  W3.camera.updateProjectionMatrix();
}

// ---- per frame ----
// Budget at 390x844 on a mid-range Android: ground+pass 2 draw calls, ridges 3,
// trees 1 instanced, town ~27, sill/rifle/carts 14, raiders <=24 sprites,
// fires <=16 sprites, post = 1 bloom chain (half-res) + 1 composite.
// Point lights are capped at 4; everything else is an additive sprite.
const MOD = { world: null, light: null, post: null, camera: null };

function buildState(G, A, E, HUD, t, dt) {
  const W = window.W;
  const L = W.L;
  const raiders = E.S.raiders.map((r) => ({ x: r.x, y: r.y, state: r.state, t: r.t, stag: r.stag }));
  const houses = E.S.houses.map((h) => ({ x: h.x, y: h.y, w: h.w, h: h.h, burn: h.burn, dead: h.burn >= 1 }));
  const sites = CFG.sites.map((site) => {
    const def = E.S.defs.find((d) => d.x === L.px(site.x) && d.y === L.py(site.y));
    return { x: site.x, y: site.y, type: site.type, built: !!def, active: !!(def && def.active), build: def ? def.build : 0 };
  });
  return {
    t, dt,
    screen: { w: W.w, h: W.h, dpr: window.devicePixelRatio || 1 },
    phase: G.state, night: G.night, intensity: G.intensity,
    powder: HUD.S.powder, powderMax: HUD.S.maxPowder, bell: HUD.S.bell,
    fires: G.fires.map((f) => ({ x: f.x / W.w, y: f.y / W.h })),
    raiders, houses, sites,
    exhale: { active: A.st.exhaling, breath: A.st.breath, lock: A.st.lock },
    shot: A.st.shot ? { t: A.st.shot.t, result: A.st.shot.r } : null
  };
}

function updateWorldDefault(state) {
  const W = window.W, L = W.L, w = state.screen.w, h = state.screen.h;
  const t = state.t;
  const walkers = [];
  for (let i = 0; i < W3.raiders.length; i++) W3.raiders[i].visible = false;
  let si = 0;
  state.raiders.forEach((r) => {
    if (si >= W3.raiders.length) return;
    const sp = W3.raiders[si++];
    const p = groundAt(r.x / w, r.y / h);
    if (!p) { sp.visible = false; return; }
    sp.position.set(p.x, 1.05, p.z);
    sp.scale.set(1.1, 2.2, 1);
    sp.material.opacity = r.state === 'walk' ? 1 : Math.max(0, 1 - r.t / 1.2);
    sp.visible = true;
    if (r.state === 'walk') walkers.push({ r, p });
  });

  for (let i = 0; i < W3.fires.length; i++) W3.fires[i].visible = false;
  state.fires.forEach((f, i) => {
    if (i >= W3.fires.length) return;
    const sp = W3.fires[i];
    const fl = 0.8 + 0.2 * Math.sin(t * 0.006 + i * 2.1);
    sp.position.set((f.x - 0.5) * 620, 1.2, -300);
    sp.scale.set(3.2 * fl, 3.2 * fl, 1);
    sp.material.opacity = Math.min(1, state.intensity) * (0.55 + 0.45 * fl);
    sp.visible = true;
  });

  for (let i = 0; i < W3.sites.length; i++) W3.sites[i].visible = false;
  state.sites.forEach((site, i) => {
    const p = groundAt(site.x, site.y);
    if (!p) return;
    if (site.built) {
      const key = 'd' + i;
      let g = W3.defGroups.find((x) => x.userData.key === key);
      if (!g) { g = W3.defMesh(site.type); g.userData.key = key; }
      g.visible = true;
      g.position.set(p.x, 0, p.z);
      g.scale.setScalar(site.active ? 1 : 0.6);
      return;
    }
    const sp = W3.sites[i];
    if (!sp) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.0028 + site.x * 5);
    sp.position.set(p.x, 0.7, p.z);
    sp.scale.set(2.4, 1.6, 1);
    sp.material.opacity = 0.25 + 0.25 * pulse;
    sp.visible = true;
  });

  state.houses.forEach((hs, i) => {
    const H = W3.houses[i];
    if (!H) return;
    const p = groundAt(hs.x / w, hs.y / h);
    if (!p) return;
    H.group.position.set(p.x, 0, p.z);
    const lit = !hs.dead && hs.burn === 0;
    H.wins.forEach((m) => { m.visible = lit; });
    if (hs.burn > 0 && hs.burn < 1) H.group.children[0].material.color.setHex(0x2a1008);
    else if (hs.dead) H.group.children[0].material.color.setHex(0x04060b);
  });

  W3.carts.forEach((c, i) => { c.visible = i < state.powder; });
  W3.bell.rotation.z = Math.sin(t * 0.02) * 0.10 * (state.bell || 0);
  return walkers;
}

function updateLightsDefault(state, walkers) {
  const list = (walkers || []).slice().sort((a, b) => b.p.z - a.p.z);
  for (let i = 0; i < W3.torches.length; i++) {
    const l = W3.torches[i], wk = list[i];
    if (!wk) { l.intensity = 0; continue; }
    l.position.set(wk.p.x + 0.4, 1.9, wk.p.z);
    l.intensity = (window.THEME && THEME.lights && THEME.lights.torchIntensity) || 5.5;
  }
}

function updateCameraDefault(state) {
  const { camera } = W3;
  const exT = state.exhale.active ? (1 - state.exhale.breath) : 0;
  const t = state.t;
  const kick = state.shot ? Math.max(0, 1 - state.shot.t / 260) : 0;
  camera.position.x = Math.sin(t * 0.00042) * 0.036 + Math.sin(t * 0.0011) * 0.012;
  camera.position.y = W3.CAM.height + Math.sin(t * 0.00061) * 0.05 - exT * 0.04;
  camera.position.z = -exT * 0.35;
  camera.rotation.x = -W3.pitch + Math.sin(t * 0.00037) * 0.003 + kick * 0.012;
  camera.rotation.y = Math.sin(t * 0.00029) * 0.004;
  const targetFov = W3.CAM.fov - exT * 6;
  camera.fov += (targetFov - camera.fov) * Math.min(1, state.dt / 90);
  camera.updateProjectionMatrix();
  return exT;
}

async function loadModules() {
  const paths = (window.THEME && THEME.modules) || {};
  const args = () => ({ THREE, scene: W3.scene, renderer: W3.renderer, camera: W3.camera, theme: window.THEME, distAt: W3.distAt });
  for (const key of ['world', 'light', 'post', 'camera']) {
    const path = paths[key];
    if (!path) continue;
    try {
      const m = await import(path);
      const name = 'create' + key.charAt(0).toUpperCase() + key.slice(1);
      if (typeof m[name] !== 'function') throw new Error('no export ' + name);
      MOD[key] = m[name](args());
    } catch (e) {
      console.warn('render module "' + key + '" failed, using the default:', e && e.message);
      MOD[key] = null;
    }
  }
  W3.modules = MOD;
}

function frame(G, A, E, HUD, t, dt) {
  if (!W3.ready) return;
  const state = buildState(G, A, E, HUD, t, dt);
  const walkers = MOD.world ? (MOD.world.update(state, t, dt), null) : updateWorldDefault(state);
  if (MOD.light) MOD.light.update(state, t, dt);
  else updateLightsDefault(state, walkers);
  let exT;
  if (MOD.camera) { MOD.camera.update(state, t, dt); exT = state.exhale.active ? (1 - state.exhale.breath) : 0; }
  else exT = updateCameraDefault(state);
  W3.scene.fog.density = 0.0012 + exT * 0.0015;
  if (MOD.post) MOD.post.render(dt, exT);
  else W3.composer.render(dt / 1000);
}

export { W3, build, resize, groundAt, tex, frame, loadModules };
window.RENDER3D = { W3, build, resize, groundAt, tex, frame, loadModules };
