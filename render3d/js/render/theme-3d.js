// The 3D look, as data.
//
// Every night hex, every intensity and every cap the render stack uses lives here. The art
// direction lane owns these values and will re-derive the palette rows from the pack albedo;
// nothing else in the stack hardcodes a colour or a light level, so a correction pass is an
// edit to this file and nothing else.
//
// If js/theme.js ever grows a `palette3d` block, it wins over this file, so the design lane can
// override from the theme it already owns.

import * as THREE from 'three';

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
    // The field is a GREEN, not a teal. His reference measures #4eae72, blue 60 below green; the
    // old row was #1d3a34, blue only 6 below green, and over 70-80% of the frame a teal tints
    // everything sitting on it, which is why the ochre roofs read olive. Luma is unchanged
    // (49 -> 48), only the hue moves.
    grass: 0x1d3c28,          // lit
    grassSide: 0x173020,      // side
    grassDark: 0x102116,      // shadow
    dirt: 0x7a6544,
    dirtLight: 0x8d7752,
    rock: 0x6f7076,
    stone: 0x9a9488,
    // the art lane's night rows for the pack's two big families: wall #4c474e, sand #4a4541
    wallNight: 0x4c474e,
    sandNight: 0x4a4541,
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
  // TINT IS ZERO. The light lane measured that a tinted light double-counts against cold
  // material rows (blue delta +8..+12 at tint 0.2, +20 at 0.45), and that the cold in this look
  // belongs to the material rows, not the lights. The rig wins on colour; the stack applies no
  // tint of its own and never multiplies a light colour.
  light: {
    keyColor: 0xffffff,
    keyIntensity: 1.10,
    fillColor: 0x7fa6d8,
    fillIntensity: 0.95,
    hemiSky: 0xdde7f2,
    hemiGround: 0xd9cebd,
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
  // Film values follow the light lane's measurements, not my taste: no colour lift (the cold is
  // in the material rows), vignette 0.07, grain 0.035 and grain only on the top tier. If their
  // film pass ships, my three switches go off with one call and the numbers still match.
  grade: {
    lift: [0.0, 0.0, 0.0],
    gain: [1.0, 1.0, 1.0],
    contrast: 1.04,
    saturation: 0.97,
    vignette: 0.07,
    grain: 0.035
  }
};

/**
 * The night transform, applied ONCE, by whoever builds the material.
 *
 *   night = HSV(hue + 28 deg, saturation * 0.87, value * ratio)
 *
 * The rig then only lights it. Nothing downstream may apply a second grade to a material: not a
 * bake, not a tint on a mesh, not an exposure multiply, and not the film pass.
 */
export const NIGHT_RATIOS = {
  grass: 0.31, sand: 0.32, wood: 0.37, wall: 0.39, rock: 0.40, thatch: 0.51,
  default: 0.40
};

export function nightGradeColor(hex, family = 'default') {
  const c = (hex && hex.isColor) ? hex.clone() : new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const ratio = NIGHT_RATIOS[family] ?? NIGHT_RATIOS.default;
  c.setHSL((hsl.h + 28 / 360) % 1, Math.min(1, hsl.s * 0.87), hsl.l * ratio);
  return c;
}

/**
 * The grade, as a per-channel multiply, for TEXTURED pack materials.
 *
 * A family is chosen by a UV offset into the atlas; a grade cannot be, because the albedo comes
 * from the texture. So for a textured material the grade is material.color: atlas block times
 * this multiplier, which is the night row applied exactly once. Family and grade are two jobs
 * with two mechanisms, and this is the second one.
 *
 * These are the light lane's measured channel multipliers, in linear space, published with the
 * arithmetic and verified to 0/0/0 against its renders column. Do not tune them here: a number
 * you do not own gets replaced from its source, not adjusted by hand.
 *
 * A row hex is the right input only where there is NO map. material.color multiplies the map, so
 * setting it to the row on a textured surface gives daylight albedo times the row, roughly the
 * row squared: a very dark frame that is actually a correct multiply on the wrong quantity.
 */
// ---------------------------------------------------------------------------------------------
// READ THIS BEFORE CHANGING A ROW BELOW.
//
// THE VILLAGE IS DELIBERATELY NOT GRADED. Every house, roof, chimney, tree and base in the town
// is drawn by render3d/js/render/geometry-town.js, which loads its parts with a plain
// GLTFLoader and never goes through AssetLoader._fixMaterials. Those materials stay white times
// their atlas texture, lit by the rig and by nothing else. That is the approved look: the gold
// roofs and the plaster walls were signed off in exactly that state.
//
// THE ROWS IN THIS FILE APPLY ONLY TO WHAT GOES THROUGH AssetLoader: the ground, the trees the
// stack plants itself, the raiders, the markers. The ground is graded and the town is not, so a
// multiplier changed here moves one and leaves the other, and a wall that looks wrong afterwards
// will be three files away from its cause.
//
// WIRING THE TOWN INTO THIS PATH WOULD CHANGE THE PICTURE, NOT FIX AN OMISSION. The composed rows
// are around 0.08 to 0.24 in linear; applied to the village they take it from albedo at full
// value to a properly graded night wall, which nobody has seen. If someone wants the village
// graded, that is an art decision with a comparison render attached, not a bug fix.
// ---------------------------------------------------------------------------------------------
export const NIGHT_MULTIPLIER = {
  // MEASURED by the light lane, LINEAR space, verified 0/0/0 against its renders column.
  // The stack multiplies in linear, and Color.setRGB() takes working (linear) space by default,
  // so these are passed exactly as published. The sRGB value is kept beside each row because it
  // is diagnostic: a family rendering near its sRGB value instead of its row means the sRGB
  // ratio was applied in linear space, which comes out 2.3x too bright.
  grass: [0.157, 0.092, 0.136],   // sRGB 0.367/0.323/0.364   tell #4da167
  sand: [0.080, 0.089, 0.120],    // sRGB 0.308/0.320/0.363   tell #bdae92
  wall: [0.091, 0.106, 0.182],    // sRGB 0.330/0.350/0.451   tell #c8b5ae
  rock: [0.073, 0.104, 0.153],    // sRGB 0.268/0.329/0.407   tell #6f7e91
  wood: [0.124, 0.160, 0.264],    // sRGB 0.369/0.392/0.447   tell #936339
  thatch: [0.231, 0.200, 0.303],  // sRGB 0.512/0.468/0.523   tell #dca14d
  default: [0.100, 0.110, 0.170]
};

/**
 * The COMBINED table: "blue wall to cream wall, then to the night row", one triple per family,
 * already composed by the light lane and published in linear space.
 *
 * It REPLACES NIGHT_MULTIPLIER row for row when it arrives; the two are never multiplied
 * together in code. The family correction is authored in byte space (1.32/1.12/0.80) and the
 * grade is linear, so composing them here would be a cross-space multiply that reads as a
 * lighting fault. Composition belongs in the one document that states the space of every row.
 */
// Same rule as NIGHT_MULTIPLIER above: the village does not pass through this table. It exists
// for materials that go through AssetLoader, and the town is not one of them.
export const FAMILY_COLOR = {
  // MEASURED and verified by the light lane. LINEAR space, applied as-is: the stack multiplies
  // in linear and Color.setRGB() takes working space by default.
  //
  // ACCEPTANCE TEST: each triple times its own atlas albedo (blue #a0a8c9, tan #f2bf99,
  // cream #fde4c7) must render #726b75. A blue block, a tan block and a cream block all land on
  // the same wall after one multiply each. Off #726b75 means a space error or a wrong albedo;
  // the tell for a space error is a wall about 2.3x too bright.
  //
  // The wall row was authored against cream, so cream carries the grade alone and blue and tan
  // carry the family ratio on top of it. The atlas cream (#fde4c7) is brighter than the swatch
  // the row was authored against (#e6cbad), which is why cream lands at about 0.80 of the plain
  // grade. That is the stand-in swatch against the real one, not a mistake.
  blue:  [0.2056, 0.1609, 0.1304],   // sRGB 0.4750/0.4226/0.3881
  tan:   [0.0814, 0.1209, 0.2392],   // sRGB 0.3140/0.3717/0.5098
  cream: [0.0736, 0.0812, 0.1334],   // sRGB 0.3004/0.3114/0.3920
};

export function nightMultiplier(family = 'default') {
  return FAMILY_COLOR[family] || NIGHT_MULTIPLIER[family] || NIGHT_MULTIPLIER.default;
}

const override = (typeof window !== 'undefined' && window.THEME && window.THEME.palette3d) || null;
export const PALETTE3D = override ? Object.assign({}, LOOK.palette, override) : LOOK.palette;
