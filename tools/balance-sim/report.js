const { loadBAL, runNight } = require('./sandbox.js');
const BAL = loadBAL();
const SKILL = {
  patient: { cycle: 1.80, pKill: 0.95, pGraze: 0.03, smart: true },
  steady:  { cycle: 2.20, pKill: 0.85, pGraze: 0.10, smart: true },
  slow:    { cycle: 2.80, pKill: 0.70, pGraze: 0.16, smart: false }
};
const P = {
  shoot: [], s1: [{ site: 0 }], s2: [{ site: 0 }, { site: 3 }],
  t_s: [{ site: 1 }, { site: 0 }], m1: [{ site: 2 }],
  s2m: [{ site: 0 }, { site: 3 }, { site: 2 }],
  s2mt: [{ site: 0 }, { site: 3 }, { site: 2 }, { site: 1 }]
};
const BEST = { 1: 'shoot', 2: 's2', 3: 'm1', 4: 't_s' };
const SEEDS = 120;
const pct = x => Math.round(100 * x) + '%';
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

function cohort(planByNight, tier) {
  let lost = 0, total = 0, burn = [];
  for (let s = 1; s <= SEEDS; s++) {
    let dead = false, b = 0;
    for (let n = 1; n <= 4; n++) {
      const r = runNight(BAL, { night: n, cartridges: BAL.nights[n - 1].cartridges, builds: P[planByNight[n]], skill: SKILL[tier], seed: s * 104729 + n });
      b += r.burnt;
      if (r.burnt >= 3) { dead = true; break; }
    }
    total++; if (dead) lost++; burn.push(b);
  }
  return { lost: pct(lost / total), mean: +mean(burn).toFixed(2) };
}

console.log('## Per night\n');
for (let n = 1; n <= 4; n++) {
  const cfgN = BAL.nights[n - 1];
  console.log(`### Night ${n}: ${cfgN.cartridges} cartridges, ${cfgN.raiders} raiders, gaps ${cfgN.gapSec[0]}-${cfgN.gapSec[1]}s, speed ${cfgN.speed}\n`);
  console.log('| plan | powder to walls | shots fired | raiders killed by walls | ' +
    Object.keys(SKILL).map(t => t + ' burnt / clean / lost').join(' | ') + ' |');
  console.log('|---|---|---|---|' + Object.keys(SKILL).map(() => '---').join('|') + '|');
  for (const [k, builds] of Object.entries(P)) {
    const cells = Object.keys(SKILL).map(t => {
      const rs = [];
      for (let s = 1; s <= SEEDS; s++) rs.push(runNight(BAL, { night: n, cartridges: cfgN.cartridges, builds, skill: SKILL[t], seed: s * 104729 + n }));
      const b = rs.map(r => r.burnt);
      return `${mean(b).toFixed(2)} / ${pct(b.filter(x => x === 0).length / b.length)} / ${pct(b.filter(x => x >= 3).length / b.length)}`;
    });
    const one = runNight(BAL, { night: n, cartridges: cfgN.cartridges, builds, skill: SKILL.patient, seed: 5 });
    console.log(`| ${k} | ${one.buildCost} | ${one.shots} | ${one.defKills.toFixed(1)} | ${cells.join(' | ')} |`);
  }
  console.log('');
}
console.log('## Four-night cohort, recommended plan per night (1 shoot, 2 s2m, 3 s2, 4 t_s)\n');
for (const t of Object.keys(SKILL)) {
  const c = cohort(BEST, t);
  console.log(`- ${t}: run lost ${c.lost}, mean houses burnt per run ${c.mean}`);
}
console.log('\n## Alternative plans for night 4, cohort level\n');
for (const plan of ['s2', 's2m', 's2mt', 't_s']) {
  const p = { 1: 'shoot', 2: 's2m', 3: 's2', 4: plan };
  for (const t of ['patient', 'steady', 'slow']) {
    const c = cohort(p, t);
    console.log(`- N4=${plan} ${t}: lost ${c.lost}, burnt ${c.mean}`);
  }
}
