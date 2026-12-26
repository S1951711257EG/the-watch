# THE WATCH render stack

Written from the tree at 359bbd6. Everything below is what the code does. Where something was
asked for and never built, the last section says so rather than describing it as if it exists.

## Routes and switches

The 2D canvas build is the default and is what `index.html` serves. The three.js build is
`render3d/index.html`, and the root page redirects to it when the URL carries `?render=3d`.

| Switch | Where | Effect |
| --- | --- | --- |
| `?render=3d` | root `index.html` | redirects to `render3d/index.html` |
| `?render=2d` | `render3d/index.html` | forces the canvas path, stack never activates |
| `?tier=high\|medium\|low\|minimal` | `boot.js` | starts on that rung; absent means auto |
| `?stats=1` or `?perf=1` | `boot.js` | on-screen numbers overlay |
| `?perf=1` | `js/perf.js` | mounts the perf panel as well |
| `?bench=1` | `boot.js` | fixed frame count, then publishes `window.__BENCH` |

The only fallback is total: if WebGL2 is missing or the shader chain will not compile, `boot.js`
never activates and the game stays the 2D build it shipped as.

## Passes

Registered by name in `stack.js`, sorted by `order`, assembled into one `EffectComposer`.

| Order | Pass | Cost, as the stack declares it | Default | Note |
| --- | --- | --- | --- | --- |
| 0 | `scene` | scene + shadow | on, locked | `RenderPass`, owns the shadow map |
| 10 | `ao` | full-res depth taps | off | 10 samples, radius 0.55, normals rebuilt from depth |
| 20 | `glow` | glow layer at half res, 3 draws | on at high only | only objects on `BLOOM_LAYER` 1 feed it |
| 30 | `smaa` | full-res 3 tap | off | |
| 50 | `film` | one full-res composite | on at high, medium, low | tone map + grade + vignette + grain in one |
| 51 | `grade` | full-res | off | split finish, for when film is off |
| 52 | `vignette` | full-res | off | split finish |
| 53 | `grain` | full-res | off | split finish |
| 60 | `output` | full-res tone map | on when film is off or split | |

At high the contract is six passes: scene + shadow, then the glow's bright, blur H and blur V, then
the composite. AO and SMAA exist and are opt-in; they are not part of that contract.

## The ladder

| Tier | dpr | AA | Shadows | Glow | Film finish | Instances |
| --- | --- | --- | --- | --- | --- | --- |
| high | 2.0 | MSAA 4 | soft 1024, every frame | on | grade, vignette, grain | 1.0 |
| medium | 2.0 | MSAA 4 | soft 1024, every frame | off | grade, vignette | 1.0 |
| low | 1.5 | MSAA 2 | off | off | grade, vignette | 0.85 |
| minimal | 1.0 | none | off | off | none, straight to canvas | 0.7 |

The governor reads the median of the last 60 frames, steps down above 19.5 ms and back up below
13.0 ms, after 40 warmup frames, with at least 75 frames between changes and six times that hold
before climbing again. Floor is minimal, ceiling is high, device pixel ratio is capped at 2.

Cut order is fixed: glow, then shadows, then pixels, then instance counts. Nothing load-bearing is
dropped without a replacement. When the shadow pass goes, the baked contact shadow takes over, so
objects still sit on the ground instead of floating.

Measured, and these are the only two figures recorded anywhere in the code: taking the shadow map
from 2048 to 1024 buys 17 ms, and turning shadows off buys 217 ms.

## Modules in `render3d/js/render/`

- `stack.js` owns the renderer, the composer, the pass chain, the ladder and the numbers.
- `boot.js` wires the stack into the game, holds the switches, and owns the fallback.
- `world.js` draws the village, the path, the raiders, the depth cue and the lantern pool.
  Placement comes from the simulation, it is not duplicated.
- `town-source.js` is the seam to the geometry lane and owns what is on the board.
- `geometry-town.js` builds the town from the GLBs. It loads through a plain `GLTFLoader`, not
  `AssetLoader`, so the village is ungraded by design: `NIGHT_MULTIPLIER` and `FAMILY_COLOR` never
  touch a house. That ungraded state is the approved look. Do not wire it.
- `materials.js` holds the one material profile: matte, flat shaded, vertex colours respected.
- `instancing.js` is `InstancePool` and static merging. The ladder calls `setVisibleFraction`.
- `loaders.js` handles GLTF with Draco and meshopt, textures with KTX2 and Basis, and the unlit
  fix that turns Kenney's `KHR_materials_unlit` into a lit `MeshStandardMaterial`.
- `env.js` builds the night sky and the environment map once, from the scene itself.
- `rig.js` is the light rig. Two live lights is the ceiling and fire lights are off by default.
- `particles.js` moves embers, smoke and sparks in the vertex shader from a seed and one clock.
- `anim.js` is skinned raiders, one mixer each, with animation LOD.
- `theme-3d.js` holds the 3D look as data: every night hex, intensity and cap.
- `passes/ao.js`, `passes/bloom.js`, `passes/film.js`, `passes/grade.js` are the post passes above.

## Not built

- There is no per-pass cost table. The two shadow figures above are the whole of the measured
  record, so a cost column per pass would be invented, not measured.
- This document did not exist until now, although `stack.js` has pointed at it since the stack
  landed.
- AO and SMAA ship switched off and are not wired to any tier.
