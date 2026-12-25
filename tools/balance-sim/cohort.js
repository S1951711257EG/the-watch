const { loadBAL, runNight } = require('./sandbox.js');
const BAL = loadBAL();
const SKILL = {
  patient: { cycle: 1.80, pKill: 0.95, pGraze: 0.03, smart: true },
  steady:  { cycle: 2.20, pKill: 0.85, pGraze: 0.10, smart: true },
  slow:    { cycle: 2.80, pKill: 0.70, pGraze: 0.16, smart: false }
};
const P = { shoot: [], s1: [{ site: 0 }], s2: [{ site: 0 }, { site: 3 }],
  t_s: [{ site: 1 }, { site: 0 }], m1: [{ site: 2 }],
  s2m: [{ site: 0 }, { site: 3 }, { site: 2 }],
  s2mt: [{ site: 0 }, { site: 3 }, { site: 2 }, { site: 1 }] };
const RANK_SEEDS = 120, COHORT_SEEDS = 200, THR = 3;

function meanBurnt(n, plan, tier, seeds) {
  let s = 0;
  for (let i = 1; i <= seeds; i++) s += runNight(BAL, { night: n, cartridges: BAL.nights[n - 1].cartridges, builds: P[plan], skill: SKILL[tier], seed: i * 104729 + n }).burnt;
  return s / seeds;
}
const best = {};
for (const t of Object.keys(SKILL)) {
  best[t] = {};
  for (let n = 1; n <= 4; n++) {
    let bk = null, bv = 1e9;
    for (const k of Object.keys(P)) { const v = meanBurnt(n, k, t, RANK_SEEDS); if (v < bv - 1e-9) { bv = v; bk = k; } }
    best[t][n] = bk;
  }
}
function cohort(planOf, tier) {
  let lost = 0, burns = [];
  for (let s = 1; s <= COHORT_SEEDS; s++) {
    let dead = false, b = 0;
    for (let n = 1; n <= 4; n++) {
      const r = runNight(BAL, { night: n, cartridges: BAL.nights[n - 1].cartridges, builds: P[planOf(n)], skill: SKILL[tier], seed: s * 15485863 + n });
      b += r.burnt;
      if (r.burnt >= THR) { dead = true; break; }
    }
    if (dead) lost++; burns.push(b);
  }
  return { lost: Math.round(100 * lost / COHORT_SEEDS), burnt: +(burns.reduce((a, c) => a + c, 0) / burns.length).toFixed(2) };
}
console.log('best plan per tier per night:');
for (const t of Object.keys(SKILL)) console.log('  ' + t + ': ' + JSON.stringify(best[t]));
console.log('\ncohort (night lost at ' + THR + ' houses burnt):');
for (const t of Object.keys(SKILL)) {
  const good = cohort(n => best[t][n], t);
  const lazy = cohort(() => 'shoot', t);
  console.log(`  ${t}: good play lost ${good.lost}% burnt ${good.burnt} | shoot-only lost ${lazy.lost}% burnt ${lazy.burnt}`);
}
