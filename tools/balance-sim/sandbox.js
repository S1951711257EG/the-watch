// Drives the game's own entities.js against js/balance.js, so tuning runs on real physics.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const ENT = fs.readFileSync(path.join(ROOT, 'js', 'entities.js'), 'utf8');

function loadBAL() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'balance.js'), 'utf8'), ctx);
  return ctx.window.BAL;
}

function makeWorld(W0, H0) {
  const town = H0 * 0.665;
  const L = {
    w: W0, h: H0, horizon: H0 * 0.372, ridgeY: H0 * 0.330, townY: town,
    townBase: H0 * 0.724, pathTop: H0 * 0.408, pathBot: town + H0 * 0.012,
    sillY: H0 * 0.768, cx: W0 * 0.5, padTop: H0 * 0.045
  };
  L.px = nx => nx * W0; L.py = ny => ny * H0;
  L.scaleAt = y => 0.42 + 0.85 * Math.max(0, Math.min(1, (y - L.pathTop) / (L.pathBot - L.pathTop)));
  return L;
}

const SCRIPTS = {};
function scriptFor() { if (!SCRIPTS.ent) SCRIPTS.ent = new vm.Script(ENT, { filename: 'entities.js' }); return SCRIPTS.ent; }

function makeSim(BAL, W0, H0) {
  const cfg = { col: {}, buildCost: BAL.defenses.stake.cost, nights: BAL.nights.map(n => ({
    cart: n.cartridges, raiders: n.raiders, speed: n.speed, gap0: n.gapSec[0], gap1: n.gapSec[1] })),
    sites: [{ id:'s1', type:'stake', x:0.315, y:0.612 }, { id:'s2', type:'trench', x:0.450, y:0.644 },
            { id:'s3', type:'mine', x:0.565, y:0.612 }, { id:'s4', type:'stake', x:0.700, y:0.644 }] };
  const ctx = { window: { BAL }, CFG: cfg, W: { L: makeWorld(W0, H0), w: W0, h: H0, glow() {}, pine() {} },
    ART: { sprite: () => false }, Math, console, Array, Object, JSON };
  ctx.window.CFG = cfg;
  vm.createContext(ctx);
  scriptFor().runInContext(ctx);
  return ctx.window.E;
}

// opts: {night, cartridges, builds:[{site, type?}], skill:{cycle,pKill,pGraze}, seed, startLit}
const POOL = new Map();
function runNight(BAL, opts) {
  const { W0 = 390, H0 = 844 } = opts;
  const key = W0 + 'x' + H0;
  if (!POOL.has(key)) POOL.set(key, makeSim(BAL, W0, H0));
  const E = POOL.get(key);
  E.resetTown();
  const night = BAL.nights[opts.night - 1];
  if (opts.carry) opts.carry.forEach(i => { E.S.houses; }); // handled below via startLit
  E.reset();
  if (opts.darkHouses) opts.darkHouses.forEach(i => { const hs = E.S.houses[i]; hs.lit = false; hs.burn = 1; });

  const spent = [];
  (opts.builds || []).forEach(b => {
    const site = { x: BAL.sites ? BAL.sites[b.site].x : [0.315,0.450,0.565,0.700][b.site],
                   y: BAL.sites ? BAL.sites[b.site].y : [0.612,0.644,0.612,0.644][b.site],
                   type: b.type || ['stake','trench','mine','stake'][b.site] };
    E.addDef(site);
    spent.push(BAL.defenses[site.type].cost);
  });
  const buildCost = spent.reduce((a, b) => a + b, 0);

  const dt = 1 / 60;
  let rng = opts.seed != null ? mulberry(opts.seed) : Math.random;
  const spawn = [];
  const g0 = night.gap0 != null ? night.gap0 : night.gapSec[0];
  const g1 = night.gap1 != null ? night.gap1 : night.gapSec[1];
  for (let i = 0; i < night.raiders; i++) spawn.push({ at: 0.4 + i * (g0 + rng() * (g1 - g0)) });

  let t = 0, si = 0, cooldown = 0, shots = 0, pk = 0, pg = 0, pm = 0;
  const st = opts.skill, carts = opts.cartridges - buildCost;
  let burnt = 0, mineKills = 0, stakeKills = 0, firstBurn = null;

  while (t < 300) {
    t += dt;
    while (si < spawn.length && spawn[si].at <= t) {
      E.spawnRaider((0.10 + 0.80 * (si / Math.max(1, night.raiders - 1))) * W0);
      si++;
    }
    E.update(dt, night.speed);

    cooldown -= dt;
    if (cooldown <= 0 && shots < carts) {
      let target = null, bestY = -1;
      E.S.raiders.forEach(r => {
        if (r.state !== 'walk' || r.y <= bestY) return;
        if (st.smart) {
          // a patient watch does not spend powder on what the stakes will take
          for (const d of E.S.defs) {
            if (d.type !== 'stake' || !d.active || d.charges <= 0) continue;
            const dx = (r.x - d.x) / (W0 * d.halfW), dy = (r.y - d.y) / (H0 * d.halfH);
            if (dx * dx + dy * dy < 2.2) return;
          }
        }
        bestY = r.y; target = r;
      });
      if (target) {
        const roll = rng();
        if (roll < st.pKill) { target.state = 'fall'; target.t = 0; pk++; }
        else if (roll < st.pKill + st.pGraze) { target.stag = 1; target.stagT = (BAL.raider.staggerMs || 6000) / 1000; pg++; }
        else pm++;
        shots++; cooldown = st.cycle;
      }
    }
    E.S.events.forEach(ev => {
      if (ev.type === 'burn') { burnt++; if (firstBurn == null) firstBurn = +t.toFixed(1); }
      if (ev.type === 'mine') mineKills += ev.kills;
      if (ev.type === 'staked') stakeKills++;
    });
    E.S.events.length = 0;
    if (si >= spawn.length && E.S.raiders.every(r => r.state === 'gone' || r.state === 'fall')) break;
  }
  return { night: opts.night, builds: (opts.builds || []).map(b => b.type || ['stake','trench','mine','stake'][b.site]),
    buildCost, carts, shots, pk, pg, pm, defKills: mineKills + stakeKills, mineKills, stakeKills,
    burnt, left: carts - shots, dur: +t.toFixed(1), firstBurn };
}

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

module.exports = { loadBAL, makeSim, runNight };

// A whole run: four nights on one town. Houses persist, so the score is the town.
function runRun(BAL, opts) {
  const { W0 = 390, H0 = 844 } = opts;
  const E = makeSim(BAL, W0, H0);
  E.resetTown();
  const rows = [];
  let lit = BAL.houses.count, ended = null;
  for (let n = 1; n <= BAL.nights.length; n++) {
    const planName = (opts.planByNight && opts.planByNight[n]) || 'shoot';
    const builds = (opts.plans && opts.plans[planName]) || [];
    const r = runNightOn(E, BAL, Object.assign({}, opts, { night: n, builds, cartridges: BAL.nights[n - 1].cartridges }));
    rows.push(r.burnt);
    lit -= r.burnt;
    if (r.burnt >= opts.burnsToLose || lit < opts.townFloor) { ended = n; break; }
  }
  return { lit, rows, ended, burnt: rows.reduce((a, c) => a + c, 0) };
}

function runNightOn(E, BAL, opts) {
  const { W0 = 390, H0 = 844 } = opts;
  const night = BAL.nights[opts.night - 1];
  E.reset();
  const spent = [];
  (opts.builds || []).forEach(b => {
    const site = { x: [0.315, 0.450, 0.565, 0.700][b.site], y: [0.612, 0.644, 0.612, 0.644][b.site],
                   type: b.type || ['stake', 'trench', 'mine', 'stake'][b.site] };
    E.addDef(site); spent.push(BAL.defenses[site.type].cost);
  });
  const buildCost = spent.reduce((a, b) => a + b, 0);
  const dt = 1 / 60;
  let rng = mulberry(opts.seed * 31 + opts.night);
  const spawn = [];
  const g0 = night.gapSec[0], g1 = night.gapSec[1];
  for (let i = 0; i < night.raiders; i++) spawn.push({ at: 0.4 + i * (g0 + rng() * (g1 - g0)) });
  let t = 0, si = 0, cooldown = 0, shots = 0;
  const st = opts.skill, carts = opts.cartridges - buildCost;
  let burnt = 0, defKills = 0;
  while (t < 300) {
    t += dt;
    while (si < spawn.length && spawn[si].at <= t) { E.spawnRaider((0.10 + 0.80 * (si / Math.max(1, night.raiders - 1))) * W0); si++; }
    E.update(dt, night.speed);
    cooldown -= dt;
    if (cooldown <= 0 && shots < carts) {
      let target = null, bestY = -1;
      E.S.raiders.forEach(r => {
        if (r.state !== 'walk' || r.y <= bestY) return;
        if (st.smart) for (const d of E.S.defs) {
          if (d.type !== 'stake' || !d.active || d.charges <= 0) continue;
          const dx = (r.x - d.x) / (W0 * d.halfW), dy = (r.y - d.y) / (H0 * d.halfH);
          if (dx * dx + dy * dy < 2.2) return;
        }
        bestY = r.y; target = r;
      });
      if (target) {
        const roll = rng();
        if (roll < st.pKill) { target.state = 'fall'; target.t = 0; }
        else if (roll < st.pKill + st.pGraze) { target.stag = 1; target.stagT = (BAL.raider.staggerMs || 6000) / 1000; }
        shots++; cooldown = st.cycle;
      }
    }
    E.S.events.forEach(ev => {
      if (ev.type === 'burn') burnt++;
      if (ev.type === 'mine') defKills += ev.kills;
      if (ev.type === 'staked') defKills++;
    });
    E.S.events.length = 0;
    if (si >= spawn.length && E.S.raiders.every(r => r.state === 'gone' || r.state === 'fall')) break;
  }
  return { night: opts.night, burnt, buildCost, shots, defKills, carts };
}

module.exports.runRun = runRun;
