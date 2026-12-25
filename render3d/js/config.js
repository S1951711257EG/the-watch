window.CFG = {
  buildCost: 2,
  breathMs: 2400,
  slow: 0.34,
  lockKill: 0.86,
  lockGraze: 0.55,
  nights: [
    { cart: 8, raiders: 5, speed: 0.034 },
    { cart: 7, raiders: 8, speed: 0.038 },
    { cart: 7, raiders: 11, speed: 0.042 },
    { cart: 6, raiders: 14, speed: 0.046 }
  ],
  sites: (window.THEME ? THEME.layout.sites : [
    { id: 's1', type: 'stake', x: 0.315, y: 0.612 },
    { id: 's2', type: 'trench', x: 0.450, y: 0.644 },
    { id: 's3', type: 'mine', x: 0.565, y: 0.612 },
    { id: 's4', type: 'stake', x: 0.700, y: 0.644 }
  ]),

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
