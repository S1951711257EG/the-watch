# Render module contract

`js/render3d.js` owns the renderer, the scene, the camera and the frame loop. Everything else
is injected. A lane writes one ES module that exports one factory; `THEME.modules` names its path:

```js
// js/theme.js
modules: {
  world:  'js/render/world.js',    // geometry, fog, per-frame placement of the world
  light:  'js/render/light.js',    // lights and the light cap
  post:   'js/render/post.js',     // the film pass
  camera: 'js/render/camera.js'    // camera life, exhale settle, recoil
}
```

Each path is resolved relative to the page. If a path is absent, empty, fails to import, or its
factory throws, the inline default in `render3d.js` is used and the game keeps running. Missing is
never fatal. A module is replaced by deleting its path from `THEME.modules`.

## Shared state (read-only for modules)

`render3d.js` builds this once per frame and hands the same object to every factory:

```js
state = {
  t, dt,                       // ms clock and delta
  screen: { w, h, dpr },       // CSS pixels
  phase: 'telegraph'|'wave'|'outcome'|'over',
  night, intensity,            // 0..1 wave telegraph
  powder, powderMax, bell,     // 0..1 bell swing
  fires:  [{ x, y }],          // screen fractions, one per raider in the wave
  raiders:[{ x, y, state, t, stag }],   // x,y in CSS px screen space
  houses: [{ x, y, w, h, burn, dead }],
  sites:  [{ x, y, type, built, active, build }],
  exhale: { active, breath, lock },
  shot:   { t, result } | null
}
```

Screen coordinates are the same ones the simulation uses, so a module places things with
`distAt(y)` (below) and never invents its own framing.

## 1. world

```js
export function createWorld({ THREE, scene, theme, distAt, camera }) {
  return {
    update(state, t, dt) {},   // place and animate everything; create geometry in the factory
    dispose() {}               // optional
  };
}
```
Owns: ground, pass, ridges, treeline, town, houses, raiders, fires, sites, defenses, the sill and
the props on it. Must not touch lights, the post chain, or the camera transform.

`distAt(screenYFraction)` returns the ground distance in world units for a screen fraction, derived
from the locked rig (fov 20, height 10, horizon 0.372). Use it for anything placed on the ground.

## 2. light

```js
export function createLighting({ THREE, scene, theme }) {
  return {
    update(state, t, dt) {},   // move/assign lights, honour theme.lights.torchCap
    dispose() {}
  };
}
```
Owns every light in the scene. Point lights are capped at `theme.lights.torchCap` (4); anything
beyond the cap must be faked with additive sprites by the world module.

## 3. post

```js
export function createPost({ THREE, renderer, scene, camera, theme }) {
  return {
    render(dt, exhale),        // exhale = 0..1 how far into the breath the player is
    setSize(w, h),
    dispose() {}
  };
}
```
Owns the composer. `render` is the only thing that presents a frame.

## 4. camera

```js
export function createCameraRig({ THREE, camera, theme }) {
  return {
    update(state, t, dt) {},   // sway, exhale settle, recoil; may change fov and position
    baseFov: theme.camera.fov
  };
}
```
Owns the camera transform only. The base rig (fov, height, horizon, pitch) is set by
`render3d.js` before the first update, and `distAt` is derived from it, so a rig must keep
`camera.fov` within a few degrees of `theme.camera.fov` or the framing drifts.
