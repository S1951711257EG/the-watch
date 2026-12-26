// Boot: wires the render stack into the game.
//
// The 2D canvas game keeps running exactly as before; this module puts a WebGL2 canvas under
// it, builds the world, and tells the 2D path which layers it now owns. If WebGL2 is missing,
// or the shader chain fails to compile, nothing here activates and the game is the 2D build it
// shipped as. That is the emergency fallback, and it is the only fallback.
//
// Query switches:
//   ?render=2d    force the canvas path
//   ?tier=low     start on a specific rung of the ladder (high|medium|low|minimal)
//   ?stats=1      on-screen numbers
//   ?bench=1      run a fixed frame count, then publish window.__BENCH
import * as THREE from 'three';
import { RenderStack, TIERS, BLOOM_LAYER, fitShadowToFocus } from './stack.js';
import { createSky, captureEnvironment, environmentFromCanvas } from './env.js';
import { WatchWorld } from './world.js';
import { createRig } from './rig.js';
import { MuzzleFlash } from './particles.js';
import { LOOK } from './theme-3d.js';
import { AssetLoader } from './loaders.js';

const params = new URLSearchParams(location.search);
const FORCE_2D = params.get('render') === '2d';
const SHOW_STATS = params.get('perf') === '1' || params.get('stats') === '1';
const BENCH = params.get('bench');
const TIER = (() => {
  const t = params.get('tier');
  return (t && ['high', 'medium', 'low', 'minimal'].includes(t)) ? t : null;
})();

const R3D = {
  active: false,
  ready: false,
  error: null,
  stack: null,
  scene: null,
  camera: null,
  world: null,
  rig: null,
  owns: (layer) => OWNED.has(layer),
  frame: () => {},
  resize: () => {},
  stats: () => null,
  setQuality: () => {},
  lockTier: () => {},
  setCamera: () => {},
  setRig: () => {},
  addPass: () => {},
  setPass: () => {},
  bench: () => Promise.resolve(null)
};

// The 2D layers the 3D world replaces. Everything else (cartridges, bell, reticle, night card,
// outcome, hint) stays on the HUD canvas above the world.
const OWNED = new Set([
  'sky', 'ridgeFar', 'ridgeMid', 'pass', 'treeline', 'fires', 'town',
  'houses', 'raiders', 'nearSlope', 'sill', 'rifle',
  'sites', 'defs'
]);

window.R3D = R3D;

function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- ground mapping

/** Screen fraction (0..1) -> the point on the ground plane under it. */
export function makeGroundMapper(camera, width, height) {
  const v = new THREE.Vector3();
  const dir = new THREE.Vector3();
  return function mapPoint(u, frac) {
    v.set(u * 2 - 1, -(frac * 2 - 1), 0.5).unproject(camera);
    if (camera.isOrthographicCamera) camera.getWorldDirection(dir);
    else dir.copy(v).sub(camera.position).normalize();
    const t = Math.abs(dir.y) < 1e-4 ? 0 : -v.y / dir.y;
    return { x: v.x + dir.x * t, z: v.z + dir.z * t };
  };
}

// ---------------------------------------------------------------- cameras

// Camera lane owns these numbers: orthographic, pitch 40, yaw 45, no roll, fixed zoom.
// 26 px per world unit means the visible world is (w/26) x (h/26) units: 15 x 32 on a 390x844
// phone. Because it is orthographic, the shadow frustum maps almost 1:1 onto it, and distance
// fog would band across the frame, so depth cueing comes from the rig and the palette instead.
export const CAMERA = { pxPerUnit: 28, pitchDeg: 35, yawDeg: 45, distance: 60 };

// ONE WORLD UNIT = ONE METRE. The board is 15 units across and 50 deep, its centre at
// (0, 0, -25), the town footprint 12 by 34 centred on the same point. Pan clamps are +/-9
// across and +/-13 along, so nothing is ever visible outside roughly 33 by 76 units. Every
// distance in this stack (near/far, culling, shadow focus, LOD) is written against that.
export const BOARD = { width: 15, depth: 50, cx: 0, cz: -25, town: { w: 12, d: 34 } };

function isoCamera(width, height) {
  const halfW = width / CAMERA.pxPerUnit / 2;
  const halfH = height / CAMERA.pxPerUnit / 2;
  // near/far sized to the board, not to a 2000-unit world: 1 to 200 keeps depth precision where
  // the geometry actually is
  const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 1, 200);
  const pitch = CAMERA.pitchDeg * Math.PI / 180;
  const yaw = CAMERA.yawDeg * Math.PI / 180;
  const d = CAMERA.distance;
  cam.position.set(
    BOARD.cx + Math.sin(yaw) * Math.cos(pitch) * d,
    Math.sin(pitch) * d,
    BOARD.cz + Math.cos(yaw) * Math.cos(pitch) * d
  );
  cam.lookAt(BOARD.cx, 0, BOARD.cz);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

function ridgeCamera(aspect) {
  const cam = new THREE.PerspectiveCamera(46, aspect, 0.1, 400);
  cam.position.set(0, 2.6, 8);
  cam.lookAt(0, 1.2, -14);
  cam.updateMatrixWorld(true);
  return cam;
}

// ---------------------------------------------------------------- boot

async function boot() {
  if (FORCE_2D || !hasWebGL2()) { R3D.error = FORCE_2D ? 'forced' : 'no webgl2'; return; }

  const host = document.getElementById('stage');
  const hud = document.getElementById('cv');
  if (!host || !hud) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  host.insertBefore(canvas, hud);

  const W0 = Math.max(280, window.innerWidth);
  const H0 = Math.max(420, window.innerHeight);
  const aspect = W0 / H0;

  const scene = new THREE.Scene();
  scene.background = null;

  const iso = isoCamera(W0, H0);
  const ridge = ridgeCamera(aspect);
  const stack = new RenderStack(canvas, {
    scene, camera: iso, quality: TIER || 'auto', maxDpr: 2, startTier: TIER || 'high'
  });

  // sky first, so the environment capture has something to catch
  const sky = createSky(LOOK.sky);
  scene.add(sky);

  const rig = createRig({ renderer: stack.renderer, focus: stack.shadowFocus });
  scene.add(rig.group);

  // The world is placed through the settled camera, so the simulation's screen positions land
  // where the simulation thinks they are. Build it once against the iso camera.
  const mapPoint = makeGroundMapper(iso, W0, H0);
  const world = new WatchWorld({ scene, stack, mapPoint });
  const assets = new AssetLoader(stack.renderer);
  world.attachAssets(assets);
  R3D.world = world;
  R3D.assets = assets;
  R3D.rig = rig;
  R3D.scene = scene;
  R3D.stack = stack;
  R3D.camera = iso;

  // ---- the town: the world lane's layout, then the world lane's real models -----------------
  try {
    await world.loadTown('data/town.json');
  } catch (e) {
    R3D.townError = 'town.json: ' + String(e && e.message || e);
  }
  try {
    const mod = await import('./geometry-town.js');
    R3D.townStats = await mod.buildGeometryTown({ world, town: world.town, base: '../models/' });
  } catch (e) {
    R3D.townError = 'models: ' + String(e && e.message || e);
    console.error('[R3D] town models failed', e);
  }

  // fire lights: the nearest three only, never more, never casting shadows
  const fires = world.firePositions ? world.firePositions() : [];
  fires.slice(0, 3).forEach(f => {
    const l = rig.addFire(new THREE.Vector3(f.x, f.y + 0.2, f.z), LOOK.light.fireIntensity);
    l.userData.base = LOOK.light.fireIntensity;
  });

  const flash = new MuzzleFlash();
  scene.add(flash.mesh, flash.light);
  const muzzle = world.muzzlePosition();
  if (muzzle) {
    flash.mesh.position.copy(muzzle);
    flash.light.position.copy(muzzle);
  }

  stack.onQuality((tier, name) => {
    world.setQuality(tier, name);
    rig.setBaked(!!tier.direct);
  });

  // Environment map, once, from the scene itself. Off by default (theme-3d.js): at night any
  // IBL term lifts the shadow faces above the 0.55 ratio and flattens the look. The code path
  // stays because a daytime or interior scene wants it.
  if (LOOK.env && LOOK.env.enabled) {
    try {
      scene.environment = captureEnvironment(stack.renderer, scene, {
        position: new THREE.Vector3(0, 6, -25), size: LOOK.env.captureSize || 96
      });
    } catch (e) {
      scene.environment = environmentFromCanvas(stack.renderer, {});
    }
  }

  stack.setSize(W0, H0);

  // ------------------------------------------------------------ frame

  const intro = { t: 0, dur: params.get('intro') === '0' ? 0 : 1.6, active: params.get('intro') !== '0' };
  if (!intro.active) world.setWatchPostVisible(false);
  const isoPos = iso.position.clone();
  const isoQuat = iso.quaternion.clone();
  const startPos = new THREE.Vector3(BOARD.cx - 4.2, 5.2, BOARD.cz + 24);
  const startQuat = ridge.quaternion.clone();
  const startSize = 4.4;

  function applyIntro(k) {
    const e = k * k * (3 - 2 * k);          // smoothstep
    iso.position.lerpVectors(startPos, isoPos, e);
    iso.quaternion.slerpQuaternions(startQuat, isoQuat, e);
    const targetHalfH = H0 / CAMERA.pxPerUnit / 2;
    const size = startSize + (targetHalfH - startSize) * e;
    const halfW = size * iso.aspect;
    iso.left = -halfW;
    iso.right = halfW;
    iso.top = size;
    iso.bottom = -size;
    iso.updateProjectionMatrix();
    iso.updateMatrixWorld(true);
  }

  let lastSim = null;
  function readSim() {
    const G = window.__WATCH;
    const E = window.E;
    const W = window.W;
    if (!G || !E || !W) return null;
    return {
      state: G.state, night: G.night, intensity: G.intensity, time: G.clock,
      w: W.w, h: W.h,
      fires: G.fires || [],
      sites: (window.CFG && window.CFG.sites) || [],
      entities: E.S
    };
  }

  R3D.frame = function frame(dt) {
    const t0 = performance.now();
    const sim = readSim();
    if (!sim) return;
    lastSim = sim;

    if (intro.active) {
      intro.t += dt;
      const k = Math.min(1, intro.t / intro.dur);
      applyIntro(k);
      if (k >= 1) { intro.active = false; world.setWatchPostVisible(false); }
    }

    stack.beginFrame();
    stack.update(dt);
    world.update(dt, sim, iso);
    rig.update(dt, stack.time);
    flash.update(dt, iso);

    // The shadow envelope is the stack's, the fit is the light lane's: their focus point, the
    // stack's camera and map size. Re-fitted every frame so the box never drifts.
    if (rig.shadowLight && stack.renderer.shadowMap.enabled) {
      fitShadowToFocus(rig.shadowLight, stack.shadowFocus);
    }
    stack.render(dt, performance.now() - t0);
  };

  R3D.setCamera = function (cam) {
    stack.setCamera(cam);
    R3D.camera = cam;
  };
  R3D.setTown = async function (data) {
    const town = world.setTown(data);
    if (world.assets) await world.prepareModels();
    return town;
  };
  R3D.setRig = function (next) {
    if (rig.group.parent) rig.group.parent.remove(rig.group);
    scene.add(next.group);
    rig = next;
    R3D.rig = next;
  };
  R3D.addPass = (name, def) => stack.addPass(name, def);
  R3D.setPass = (name, on) => stack.setPass(name, on);
  R3D.setQuality = (name) => stack.applyTier(name);
  R3D.lockTier = (name) => stack.lockTier(name);
  R3D.stats = () => {
    const s = stack.stats();
    s.assets = stack.assets ? stack.assets.report() : null;
    s.webgl = stack.capabilities;
    return s;
  };
  R3D.flash = () => flash.fire();
  R3D.resize = function (w, h) {
    stack.setSize(w, h);
    iso.aspect = w / h;
    iso.left = -w / CAMERA.pxPerUnit / 2;
    iso.right = w / CAMERA.pxPerUnit / 2;
    iso.top = h / CAMERA.pxPerUnit / 2;
    iso.bottom = -h / CAMERA.pxPerUnit / 2;
    iso.updateProjectionMatrix();
  };

  R3D.bench = async function ({ frames = 480 } = {}) {
    return new Promise(resolve => {
      const samples = [];
      let n = 0;
      let last = performance.now();
      const step = () => {
        const now = performance.now();
        const dt = Math.min(50, now - last);
        last = now;
        n++;
        if (n > 60) samples.push(dt);      // ignore the warm-up
        if (n < frames) requestAnimationFrame(step);
        else {
          samples.sort((a, b) => a - b);
          const med = samples[samples.length >> 1];
          const p95 = samples[Math.floor(samples.length * 0.95)];
          resolve({
            frames: samples.length,
            medianMs: +med.toFixed(2),
            p95Ms: +p95.toFixed(2),
            fps: +(1000 / med).toFixed(1),
            stats: stack.stats(),
            tier: stack.tierName
          });
        }
      };
      requestAnimationFrame(step);
    });
  };

  // ---- the numbers, behind one tap
  const hudEl = document.createElement('div');
  hudEl.id = 'r3d-hud';
  hudEl.style.cssText = 'position:fixed;right:6px;bottom:6px;z-index:9;font:11px/1.3 ui-monospace,monospace;' +
    'color:#dbe6f2;background:rgba(4,6,13,0.62);padding:3px 6px;border-radius:4px;pointer-events:none;display:none';
  document.body.appendChild(hudEl);
  let hudOn = SHOW_STATS;
  function drawHud() {
    if (!hudOn) { hudEl.style.display = 'none'; return; }
    const s = stack.stats();
    hudEl.style.display = 'block';
    hudEl.textContent = `${s.tier}  ${s.ms.toFixed(1)}ms  p95 ${s.p95.toFixed(1)}  ${s.calls} calls  ` +
      `${(s.triangles / 1000).toFixed(0)}k tris  dpr${s.dpr}`;
  }
  setInterval(drawHud, 250);
  R3D.toggleStats = () => { hudOn = !hudOn; drawHud(); return hudOn; };
  // a tap in the very corner toggles it, so one look is enough
  window.addEventListener('pointerdown', (e) => {
    if (e.clientX > window.innerWidth - 56 && e.clientY > window.innerHeight - 56) R3D.toggleStats();
  }, { passive: true });

  R3D.ready = true;
  R3D.active = true;
  R3D.stack = stack;

  // ------------------------------------------------------------ diagnostics

  // One tap shows the numbers: draw calls, triangles, frame time, p95, tier, passes.
  // Off by default; the flag in the URL turns it on for a bench run.
  if (SHOW_STATS || BENCH) {
    const el = document.createElement('div');
    el.id = 'gl-stats';
    el.style.cssText = 'position:fixed;left:6px;top:6px;z-index:9;font:11px/1.35 ui-monospace,monospace;' +
      'color:#cfe0f0;background:rgba(4,6,13,0.72);padding:5px 7px;border-radius:4px;white-space:pre;pointer-events:none';
    document.body.appendChild(el);
    R3D.statsEl = el;
    setInterval(() => {
      const s = stack.stats();
      el.textContent =
        `calls ${s.calls}  tris ${(s.triangles / 1000).toFixed(1)}k\n` +
        `ms ${s.ms.toFixed(1)}  fps ${s.fps.toFixed(0)}  ${s.tier}\n` +
        `dpr ${s.dpr}  ${s.drawSize[0]}x${s.drawSize[1]}\n` +
        `pass ${s.passes.join(',')}`;
    }, 250);
  }

  if (BENCH) {
    // wait for the intro to settle, then measure
    setTimeout(async () => {
      const result = await R3D.bench({ frames: parseInt(BENCH, 10) > 1 ? parseInt(BENCH, 10) : 480 });
      window.__BENCH = result;
      document.title = 'BENCH ' + JSON.stringify(result.stats.calls) + ' calls';
      const el = document.getElementById('gl-stats');
      if (el) el.textContent += '\n\nBENCH ' + JSON.stringify(result, null, 1).slice(0, 900);
    }, 2600);
  }

  window.__R3D_READY = true;
  window.dispatchEvent(new CustomEvent('r3d-ready'));
}

boot().catch(err => {
  R3D.error = String(err && err.message || err);
  console.error('[R3D] boot failed', err);
  const gl = document.getElementById('gl');
  if (gl) gl.remove();
});
