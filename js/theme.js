// The look is data. Everything visible reads from here: palette, type, composition,
// layer order and the asset for each slot. Swap a value or drop a PNG; do not rewrite.
window.THEME = {
  palette: {
    sky0: '#03050b', sky1: '#081426', sky2: '#0d1d33',
    ridgeFar: '#081120', ridgeMid: '#0a1526', ridgeNear: '#0c1a2c',
    ground0: '#091223', ground1: '#050a14', tree: '#03060b',
    raider: '#04060a', sill: '#03050a',
    fire: '#ffb15a', ember: '#ff8a3c', warm: '#f0a94a',
    gold: '#e8b877', cold: '#8fb8da', red: '#e2683f',
    ink: '#e2e8f0', dim: 'rgba(226,232,240,0.62)'
  },
  fonts: {
    display: 'Georgia, "Times New Roman", serif',
    body: 'Georgia, "Times New Roman", serif'
  },
  type: {
    night: 0.046, title: 0.046, line: 0.040, prompt: 0.026, label: 0.020
  },
  tracking: { night: 0.42, label: 0.30 },

  // camera locked to the 2D frame: horizon, town line and treeline land on the
  // fractions the 2D design used, so the 3D inherits that framing
  camera: { fov: 20, height: 10, horizon: 0.372, townLine: 0.655, treeline: 0.375, sillLine: 0.768, near: 0.05, far: 4000 },
  // which pack the model slots resolve against, and which camera frame is active
  pack: 'assets/models.json',
  // camera states: each night opens on the ridge, then pulls back and up into the iso view
  // as the first fires light. The camera lane drives the transition; this is only the config.
  cameraMode: 'iso',
  cameraStates: {
    ridge: { fov: 20, height: 10, horizon: 0.372, distance: 0, pitchDown: 0.0447 },
    iso:   { fov: 32, height: 26, horizon: 0.30, distance: 42, yaw: 0.78, pitchDown: 0.62 }
  },
  intro: { from: 'ridge', to: 'iso', durationMs: 2600, startAt: 'firstFire' },

  // injected render modules; delete a path to fall back to the inline default
  modules: { world: '', light: '', post: '', camera: '' },
  fog: '#060b14',
  lights: { ambient: 0x1a2534, ambientIntensity: 0.75, sky: 0x223a55, ground: 0x04060a,
    hemiIntensity: 0.55, moon: 0x9fc4e8, moonIntensity: 0.55, torch: 0xffa64a, torchIntensity: 5.5, torchCap: 4 },
  post: { bloomIntensity: 0.9, bloomThreshold: 0.62, vignetteOffset: 0.30, vignetteDarkness: 0.70, grain: 0.22 },

  // composition, all fractions of the viewport
  layout: {
    horizon: 0.372, pathTop: 0.408, townY: 0.655, townBase: 0.724, sillY: 0.768,
    houseCount: 9,
    powder: { x0: 0.315, span: 0.40, y: 0.812, size: 0.036 },
    bell: { x: 0.135, y: 0.826, r: 0.072 },
    rifle: { cx: 0.28, cy: 0.883, w: 0.78, h: 0.20 },
    sites: [
      { id: 's1', type: 'stake',  x: 0.315, y: 0.612 },
      { id: 's2', type: 'trench', x: 0.450, y: 0.644 },
      { id: 's3', type: 'mine',   x: 0.565, y: 0.612 },
      { id: 's4', type: 'stake',  x: 0.700, y: 0.644 }
    ]
  },

  // layers drawn on the 2D canvas when the 3D renderer owns the world
  hudLayers: ['overlay', 'nightLabel', 'outcome'],

  // draw order: every visible thing is a layer, in this order
  layers: ['sky', 'ridgeFar', 'ridgeMid', 'pass', 'treeline', 'fires', 'town',
    'houses', 'sites', 'raiders', 'defs', 'nearSlope', 'sill', 'powder', 'bell',
    'rifle', 'overlay', 'nightLabel', 'outcome'],

  // slot name -> plate rect [x, y, w, h] or sprite box [w, h]
  assets: {
    sky:          { kind: 'plate',  rect: [0, 0.00, 1, 0.40] },
    ridgeFar:     { kind: 'plate',  rect: [0, 0.22, 1, 0.16] },
    ridgeMid:     { kind: 'plate',  rect: [0, 0.29, 1, 0.10] },
    pass:         { kind: 'plate',  rect: [0, 0.372, 1, 0.29] },
    treeline:     { kind: 'plate',  rect: [0, 0.340, 1, 0.06] },
    town:         { kind: 'plate',  rect: [0, 0.636, 1, 0.10] },
    nearSlope:    { kind: 'plate',  rect: [0, 0.720, 1, 0.048] },
    sill:         { kind: 'plate',  rect: [0, 0.768, 1, 0.232] },
    fire:         { kind: 'sprite', box: [0.085, 0.085] },
    raider:       { kind: 'sprite', box: [1.50, 2.60], unit: 'raider' },
    house:        { kind: 'sprite', box: [1.16, 1.72], unit: 'house' },
    houseBurning: { kind: 'sprite', box: [1.16, 1.80], unit: 'house' },
    houseDark:    { kind: 'sprite', box: [1.16, 1.72], unit: 'house' },
    siteStake:    { kind: 'sprite', box: [0.105, 0.045], unit: 'screen' },
    siteTrench:   { kind: 'sprite', box: [0.115, 0.038], unit: 'screen' },
    siteMine:     { kind: 'sprite', box: [0.095, 0.050], unit: 'screen' },
    defStake:     { kind: 'sprite', box: [0.155, 0.045], unit: 'screen' },
    defTrench:    { kind: 'sprite', box: [0.155, 0.038], unit: 'screen' },
    defMine:      { kind: 'sprite', box: [0.110, 0.048], unit: 'screen' },
    cartridge:    { kind: 'sprite', box: [0.030, 0.046], unit: 'screen' },
    bell:         { kind: 'sprite', box: [0.150, 0.150], unit: 'screen' },
    flask:        { kind: 'sprite', box: [0.150, 0.150], unit: 'screen' },
    rifle:        { kind: 'sprite', box: [0.78, 0.20], unit: 'screen' },
    reticle:      { kind: 'sprite', box: [0.12, 0.12], unit: 'screen' }
  }
};
