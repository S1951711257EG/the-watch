// Boots the whole game headlessly (fake canvas + DOM) and drives it with real pointer
// events. Proves the data files, the engine hooks and the night flow still work.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

function fakeAny() {
  const f = function () { return fakeAny(); };
  return new Proxy(f, {
    get(t, k) { if (k === 'width' || k === 'height') return 10; if (k === 'naturalWidth') return 0; return fakeAny(); },
    set() { return true; }
  });
}
function fakeCtx() {
  const t = {};
  return new Proxy(t, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'getImageData') return () => ({ data: [] });
      if (k === 'canvas') return { width: 390, height: 844 };
      return (o[k] = function () {});
    },
    set(o, k, v) { o[k] = v; return true; }
  });
}
function fakeCanvas() {
  const listeners = {};
  return {
    width: 390, height: 844, style: {}, listeners,
    getContext: () => fakeCtx(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
    addEventListener: (k, fn) => { (listeners[k] = listeners[k] || []).push(fn); },
    setPointerCapture() {}, releasePointerCapture() {}
  };
}

const cv = fakeCanvas();
const rafQ = [];
const win = {
  innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
  addEventListener() {}, setTimeout: (f, ms) => 0, clearTimeout() {},
  requestAnimationFrame: fn => { rafQ.push(fn); return rafQ.length; },
  document: { getElementById: id => (id === 'cv' ? cv : fakeCanvas()), createElement: () => fakeCanvas() },
  Image: class { constructor() { this.dataset = {}; } set src(v) { this.naturalWidth = 0; if (this.onerror) this.onerror(); } },
  performance: { now: () => 0 },
  Math, console, JSON, Date, Object, Array, Number, String, isNaN, parseInt, parseFloat
};
win.window = win;
const ctx = vm.createContext(win);
for (const f of ['js/theme.js', 'js/balance.js', 'js/config.js', 'js/assets.js', 'js/world.js', 'js/entities.js', 'js/aim.js', 'js/hud.js', 'js/game.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
}

let now = 0;
function frame(ms) {
  const fn = rafQ.shift();
  if (!fn) throw new Error('no frame queued');
  now += ms;
  fn(now);
}
function pointer(kind, x, y) {
  (cv.listeners['pointer' + kind] || []).forEach(f => f({ clientX: x, clientY: y, pointerId: 1, preventDefault() {} }));
}

const G = win.__WATCH, HUD = win.HUD, E = win.E, CFG = win.CFG, BAL = win.BAL;
const out = { nights: CFG.nights.map(n => [n.cart, n.raiders, n.speed]), loseAt: CFG.loseAt, sites: CFG.sites.length };
frame(16);
out.night1 = { state: G.state, powder: HUD.S.powder };

// tap the first site: cost must be the stake's own price, and the spend must exist
const site = CFG.sites[0];
const before = HUD.S.powder;
const sx = site.x * win.innerWidth, sy = site.y * win.innerHeight;
pointer('down', sx, sy); pointer('up', sx, sy);
frame(16);
out.build = { before, after: HUD.S.powder, cost: CFG.costOf(site.type), defs: E.S.defs.length, spend: !!G.spend };

// fire one shot: powder down by exactly one
const p2 = HUD.S.powder;
pointer('down', 195, 300);
for (let i = 0; i < 40; i++) frame(16);
pointer('up', 195, 300);
frame(16);
out.shot = { before: p2, after: HUD.S.powder };

// let night 1 run out and check the outcome card
for (let i = 0; i < 3000 && G.state !== 'outcome'; i++) frame(16);
out.night1End = { state: G.state, lost: G.lost, lostRun: G.lostRun, title: G.outcome && G.outcome.title, lines: G.outcome && G.outcome.lines };

// jump to night 3 and force a rout: burn three houses
G.night = 3; G.state = 'wave'; G.spawnQ = []; G.lost = 0; E.reset();
for (let i = 0; i < 6 && G.lost < 3; i++) { E.spawnRaider(120 + (i % 5) * 40); for (let k = 0; k < 400; k++) frame(16); }
for (let i = 0; i < 4000 && G.state !== 'outcome'; i++) frame(16);
out.lostPrompt = G.outcome && G.outcome.prompt;
// tap through the loss card: a rout must send the player back to night one
pointer('down', 195, 400); pointer('up', 195, 400);
for (let i = 0; i < 60; i++) frame(16);
pointer('down', 195, 400); pointer('up', 195, 400);
for (let i = 0; i < 60; i++) frame(16);
out.afterRout = { state: G.state, night: G.night };
out.rout = { lost: G.lost, lostRun: G.lostRun, state: G.state, lines: G.outcome && G.outcome.lines };
console.log(JSON.stringify(out, null, 1));
