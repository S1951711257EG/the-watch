const { loadBAL, runNight } = require('./sandbox.js');
const BAL = loadBAL();
const SKILL = {
  patient: { cycle: 1.80, pKill: 0.95, pGraze: 0.03, smart: true },
  steady:  { cycle: 2.20, pKill: 0.85, pGraze: 0.10, smart: true },
  slow:    { cycle: 2.80, pKill: 0.70, pGraze: 0.16, smart: false }
};
const P = { shoot: [], s2: [{ site: 0 }, { site: 3 }], m1: [{ site: 2 }],
  s2m: [{ site: 0 }, { site: 3 }, { site: 2 }], s2mt: [{ site: 0 }, { site: 3 }, { site: 2 }, { site: 1 }],
  t_s: [{ site: 1 }, { site: 0 }] };
const PLAN = { 1: 'shoot', 2: 's2m', 3: 's2', 4: 's2m' };
const SEEDS = 120;
function cohort(plan, tier, thr) {
  let lost = 0, burn = [];
  for (let s = 1; s <= SEEDS; s++) {
    let dead = false, b = 0;
    for (let n = 1; n <= 4; n++) {
      const r = runNight(BAL, { night: n, cartridges: BAL.nights[n - 1].cartridges, builds: P[plan[n]], skill: SKILL[tier], seed: s * 104729 + n });
      b += r.burnt; if (r.burnt >= thr) { dead = true; break; }
    }
    if (dead) lost++; burn.push(b);
  }
  return { lost: Math.round(100 * lost / SEEDS) + '%', mean: +(burn.reduce((a, c) => a + c, 0) / burn.length).toFixed(2) };
}
console.log('threshold: night lost when N houses burn');
for (const thr of [3, 4, 5]) {
  const row = Object.keys(SKILL).map(t => `${t} ${cohort(PLAN, t, thr).lost}`).join('  ');
  console.log(`  lost at >=${thr}: ${row}`);
}
console.log('\nper-night burn distribution (recommended plan), patient/steady/slow');
for (let n = 1; n <= 4; n++) {
  const out = [];
  for (const t of Object.keys(SKILL)) {
    const bs = [];
    for (let s = 1; s <= SEEDS; s++) bs.push(runNight(BAL, { night: n, cartridges: BAL.nights[n - 1].cartridges, builds: P[PLAN[n]], skill: SKILL[t], seed: s * 104729 + n }).burnt);
    const p = k => Math.round(100 * bs.filter(x => x >= k).length / bs.length);
    out.push(`${t}: mean ${(bs.reduce((a, c) => a + c, 0) / bs.length).toFixed(2)} P>=2 ${p(2)}% P>=3 ${p(3)}% P>=4 ${p(4)}%`);
  }
  console.log(`N${n} ${PLAN[n]}: ` + out.join(' | '));
}
