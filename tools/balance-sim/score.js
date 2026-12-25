// The score is the town: houses lit out of nine, carried across four nights.
const { loadBAL, runRun } = require('./sandbox.js');
const fs = require('fs');
const base = loadBAL();
const SKILL = {
  patient: { cycle: 1.80, pKill: 0.95, pGraze: 0.03, smart: true },
  steady:  { cycle: 2.20, pKill: 0.85, pGraze: 0.10, smart: true },
  slow:    { cycle: 2.80, pKill: 0.70, pGraze: 0.16, smart: false }
};
const P = { shoot: [], s2: [{ site: 0 }, { site: 3 }], s2m: [{ site: 0 }, { site: 3 }, { site: 2 }],
  s2mt: [{ site: 0 }, { site: 3 }, { site: 2 }, { site: 1 }], t_s: [{ site: 1 }, { site: 0 }], m1: [{ site: 2 }] };
const GOOD = { patient: { 1: 'shoot', 2: 's2', 3: 'm1', 4: 't_s' },
               steady:  { 1: 'shoot', 2: 's2m', 3: 's2m', 4: 's2mt' },
               slow:    { 1: 'm1', 2: 's2m', 3: 's2', 4: 's2mt' } };
const N = 160;
const cands = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const cand of cands) {
  const BAL = JSON.parse(JSON.stringify(base));
  BAL.nights = cand.nights;
  if (cand.defenses) for (const k of Object.keys(cand.defenses)) Object.assign(BAL.defenses[k], cand.defenses[k]);
  console.log('=== ' + cand.name + '  (night lost at ' + (cand.burnsToLose || 4) + ' burns, town floor 3 lit)');
  for (const t of Object.keys(SKILL)) {
    for (const [label, plan] of [['good plans', GOOD[t]], ['shoot only', { 1: 'shoot', 2: 'shoot', 3: 'shoot', 4: 'shoot' }]]) {
      const lits = []; let ends = [0, 0, 0, 0];
      for (let s = 1; s <= N; s++) {
        const r = runRun(BAL, { skill: SKILL[t], seed: s * 7919, planByNight: plan, plans: P, burnsToLose: cand.burnsToLose || 4, townFloor: 3 });
        lits.push(r.lit); ends[(r.ended || 4) - 1]++;
      }
      lits.sort((a, b) => a - b);
      const mean = (lits.reduce((a, c) => a + c, 0) / N).toFixed(1);
      const q = p => lits[Math.floor(p * (N - 1))];
      console.log(`  ${t.padEnd(8)} ${label.padEnd(11)} lit mean ${mean}  p10 ${q(.1)} p50 ${q(.5)} p90 ${q(.9)}  ended n1/n2/n3/n4 ${ends.join('/')}`);
    }
  }
}
