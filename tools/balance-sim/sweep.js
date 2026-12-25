const { loadBAL, runNight } = require('./sandbox.js');
const fs = require('fs');
const base = loadBAL();
const SKILL = {
  patient: { cycle: 1.80, pKill: 0.95, pGraze: 0.03, smart: true },
  steady:  { cycle: 2.20, pKill: 0.85, pGraze: 0.10, smart: true },
  slow:    { cycle: 2.80, pKill: 0.70, pGraze: 0.16, smart: false }
};
const PLANS = {
  shoot: [], s1: [{ site: 0 }], s2: [{ site: 0 }, { site: 3 }],
  t_s: [{ site: 1 }, { site: 0 }], m1: [{ site: 2 }],
  s2m: [{ site: 0 }, { site: 3 }, { site: 2 }],
  s2mt: [{ site: 0 }, { site: 3 }, { site: 2 }, { site: 1 }],
  m_t: [{ site: 2 }, { site: 1 }]
};
const SEEDS = 60;
const cands = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const cand of cands) {
  const BAL = JSON.parse(JSON.stringify(base));
  BAL.nights = cand.nights;
  if (cand.trench) Object.assign(BAL.defenses.trench, cand.trench);
  if (cand.mine) Object.assign(BAL.defenses.mine, cand.mine);
  if (cand.stake) Object.assign(BAL.defenses.stake, cand.stake);
  console.log('=== ' + cand.name);
  for (let n = 1; n <= BAL.nights.length; n++) {
    const rows = {};
    for (const tier of Object.keys(SKILL)) {
      rows[tier] = {};
      for (const [k, builds] of Object.entries(PLANS)) {
        const rs = [];
        for (let s = 1; s <= SEEDS; s++) rs.push(runNight(BAL, { night: n, cartridges: BAL.nights[n - 1].cartridges, builds, skill: SKILL[tier], seed: s * 7919 + n }));
        const b = rs.map(r => r.burnt);
        rows[tier][k] = {
          b: +(b.reduce((a, c) => a + c, 0) / b.length).toFixed(2),
          clean: Math.round(100 * b.filter(x => x === 0).length / b.length),
          lost: Math.round(100 * b.filter(x => x >= 3).length / b.length),
          def: +(rs.reduce((a, r) => a + r.defKills, 0) / rs.length).toFixed(1)
        };
      }
    }
    const cell = t => Object.entries(rows[t]).map(([k, v]) => `${k} ${v.b}b/${v.clean}c/${v.lost}L`).join(' ');
    console.log(`N${n} C${BAL.nights[n-1].cartridges} R${BAL.nights[n-1].raiders}`);
    console.log('  patient ' + cell('patient'));
    console.log('  steady  ' + cell('steady'));
    console.log('  slow    ' + cell('slow'));
  }
}
