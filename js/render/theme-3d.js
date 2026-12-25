// The 3D look, as data.
//
// Every night hex, every intensity and every cap the render stack uses lives here. The art
// direction lane owns these values and will re-derive the palette rows from the pack albedo;
// nothing else in the stack hardcodes a colour or a light level, so a correction pass is an
// edit to this file and nothing else.
//
// If js/theme.js ever grows a `palette3d` block, it wins over this file, so the design lane can
// override from the theme it already owns.

export const LOOK = {
  // --- palette. Night is low light on saturated albedo, not low albedo: keep the greens and
  // the golds present, and let the rig decide how much of them you see.
  //
  // The art direction lane derives these from the pack albedo rather than fixing them:
  //   night = HSV(hue + 28 deg, saturation * 0.87, value * ratio)
  // with per-material value ratios grass 0.31, sand 0.32, wood 0.37, cream wall 0.39,
  // rock 0.40, thatch 0.51. When it publishes the derived rows, replace the hexes below; the
  // ratios are recorded here so the derivation lives next to the values it produces.
  palette: {
    grass: 0x3d5732,
    grassDark: 0x2b3f27,
    dirt: 0x7a6544,
    dirtLight: 0x8d7752,
    rock: 0x6f7076,
    stone: 0x9a9488,
    wood: 0x6b4a2a,
    woodDark: 0x3a2716,
    roofGold: 0xd8a63a,
    roofSlate: 0x4a525e,
    cloth: 0x8d3a30,
    skin: 0x9c7a5e,
    foliage: 0x2f5335,
    window: 0xffc061,
    fire: 0xffb15a,
    ember: 0xff8a3c
  },

  // --- light. One warm key, a cool fill, a whisper of sky. Face ratios the art lane set:
  // lit 1.00, side 0.80, shadow 0.55. That is a narrow spread on purpose: flat, not contrasty.
  // The key is COLD moonlight; the fires, windows and torches are the warm practicals. That is
  // the contrast the reference is built on, and it is what stops a night frame reading orange.
  light: {
    keyColor: 0xa8c6ea,
    keyIntensity: 1.10,
    fillColor: 0x7fa6d8,
    fillIntensity: 0.95,
    hemiSky: 0x1e3550,
    hemiGround: 0x241a10,
    hemiIntensity: 1.35,
    fireIntensity: 26,
    fireDistance: 16,
    exposure: 0.98
  },

  // --- bloom ceiling, from the art lane's measurement: 0.12 of the light colour at 1.5 units
  // of radius. Anything above this turns the frame into haze and eats the green.
  bloom: {
    strength: 0.42,
    radius: 0.5,
    threshold: 0.9,
    glowOpacity: 0.14,
    emberOpacity: 0.5
  },

  sky: { zenith: 0x050810, horizon: 0x152840, glow: 0x4a2c14 },

  // Image-based lighting: built by env.js from the scene itself, OFF by default. At night any
  // environment term lifts the shadow faces above the 0.55 ratio the art lane set.
  env: { enabled: false, intensity: 0.0, captureSize: 96 },

  // --- grade. Slight cool in the shadows, warm in the highlights, a little saturation back.
  grade: {
    lift: [0.014, 0.022, 0.042],
    gain: [1.05, 1.0, 0.95],
    contrast: 1.06,
    saturation: 0.95,
    vignette: 0.12,
    grain: 0.028
  }
};

const override = (typeof window !== 'undefined' && window.THEME && window.THEME.palette3d) || null;
export const PALETTE3D = override ? Object.assign({}, LOOK.palette, override) : LOOK.palette;
