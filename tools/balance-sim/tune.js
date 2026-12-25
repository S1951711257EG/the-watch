const { loadBAL, runNight } = require('./sandbox.js');
const fs = require('fs');
const path = require('path');

const BAL = loadBAL();
// p is tied to cycle: the breath meter is the budget, and rushing it costs accuracy.
const SKILL = {
  patient: { cycle: 2.10, pKill: 0.97, pGraze: 0.02, smart: true },
  steady:  { cycle: 1.80, pKill: 0.88, pGraze: 0.08, smart: true },
  rushed:  { cycle: 1.40, pKill: 0.72, pGraze: 0.14, smart: false }
};
const STRATS = {
  'shoot only':      [],
  'stake x1':        [{ site: 0 }],
  'stake x2':        [{ site: 0 }, { site: 3 }],
  'trench + stake':  [{ site: 1 }, { site: 0 }],
  'mine x1':         [{ site: 2 }],
  'stake+mine':      [{ site: 0 }, { site: 2 }],
  'all four':        [{ site: 0 }, { site: 1 }, { site: 2 }, { site: 3 }]
};
const SEEDS = 80;

function stat(rows) {
  const b = rows.map(r => r.burnt);
  const mean = b.reduce((a, c) => a + c, 0) / b.length;
  const zero = b.filter(x => x === 0).length / b.length;
  const three = b.filter(x => x >= 3).length / b.length;
  const def = rows.reduce((a, r) => a + r.defKills, 0) / rows.length;
  return { mean: +mean.toFixed(2), clean: +(zero * 100).toFixed(0), lost: +(three * 100).toFixed(0), def: +def.toFixed(1) };
}

const bal = process.argv[2] ? loadBAL(process.argv[2]) : BAL;
let out = [];
for (let n = 1; n <= bal.nights.length; n++) {
  for (const tier of Object.keys(SKILL)) {
    const cells = [];
    for (const [name, builds] of Object.entries(STRATS)) {
      const rows = [];
      for (let s = 1; s <= SEEDS; s++) {
        rows.push(runNight(bal, { night: n, cartridges: bal.nights[n - 1].cartridges, builds, skill: SKILL[tier], seed: s * 7919 }));
      }
      const st = stat(rows);
      cells.push({ name, ...st });
    }
    out.push({ night: n, tier, cells });
  }
}
const line = out.map(o => `N${o.night} ${o.tier.padEnd(8)} ` + o.cells.map(c => `${c.name}: ${c.mean}b clean${c.clean}% lost${c.lost}% def${c.def}`).join(' | ')).join('\n');
console.log(line);
