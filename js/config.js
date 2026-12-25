// Night economy comes from js/balance.js. This file only adapts it for the engine.
window.CFG = (function () {
  const B = window.BAL;
  const nights = B.nights.map(function (n) {
    return { cart: n.cartridges, raiders: n.raiders, speed: n.speed, gap0: n.gapSec[0], gap1: n.gapSec[1], note: n.note };
  });
  const sites = (window.THEME ? THEME.layout.sites : [
    { id: 's1', type: 'stake', x: 0.315, y: 0.612 },
    { id: 's2', type: 'trench', x: 0.450, y: 0.644 },
    { id: 's3', type: 'mine', x: 0.565, y: 0.612 },
    { id: 's4', type: 'stake', x: 0.700, y: 0.644 }
  ]);
  return {
    buildCost: B.defenses.stake.cost,
    loseAt: B.houses.burnsToLose,
    houseCount: B.houses.count,
    townFloor: B.houses.townFloor,
    costOf: function (type) { return (B.defenses[type] && B.defenses[type].cost) || 2; },
    breathMs: B.shot.breathMs,
    slow: B.shot.slowmo,
    lockKill: B.shot.killLock,
    lockGraze: B.shot.grazeLock,
    nights: nights,
    sites: sites,
    col: (window.THEME ? THEME.palette : {
      sky0: '#03050b', sky1: '#081426', sky2: '#0d1d33',
      ridgeFar: '#081120', ridgeMid: '#0a1526', ridgeNear: '#0c1a2c',
      ground0: '#091223', ground1: '#050a14',
      tree: '#03060b', raider: '#04060a',
      fire: '#ffb15a', ember: '#ff8a3c', warm: '#f0a94a',
      gold: '#e8b877', cold: '#8fb8da', red: '#e2683f',
      sill: '#03050a'
    })
  };
})();
