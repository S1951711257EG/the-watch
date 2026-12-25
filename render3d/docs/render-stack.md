# The render stack

THE WATCH is a three.js WebGL2 game that opens as a static page. No bundler, no build step:
three.js r188 is vendored into `vendor/three/`, and `index.html` maps `three` and `three/addons/`
through an import map. `js/render/` is the stack; the 2D canvas game underneath is the
emergency fallback and nothing else.

```
js/render/
  stack.js      renderer, post chain, tier ladder, shadow fit, numbers   <- the module
  theme-3d.js   every night hex, every intensity, every cap             <- the look, as data
  boot.js       wires the stack into the game, owns window.R3D
  world.js      the board: ground, village, trees, fires, watch post
  rig.js        the provisional light rig (the light lane replaces it)
  materials.js  one opaque material, one glow material, one actor material
  loaders.js    GLTF + Draco + meshopt + KTX2, and the unlit fix
  instancing.js instanced pools and static merging
  anim.js       skinned actors, per-instance mixers, animation LOD
  particles.js  GPU embers, smoke, muzzle flash
  env.js        sky (with stars), environment capture
  passes/
    bloom.js    selective glow: bright, blurH, blurV
    film.js     tone map + grade + vignette + grain, one composite
    ao.js       depth-only ambient occlusion (opt-in)
    grade.js    the split versions of the film effects (opt-in)
```

## One number everyone builds to

**One world unit is one metre.** The board is **15 units across and 50 deep**, centred on
**(0, 0, -25)**. The town footprint is **12 by 34**, centred on the same point. The camera's pan
clamps are +/-9 across and +/-13 along, so nothing is ever visible outside about **33 by 76
units**. Near/far, culling distances, LOD switches, the shadow focus and the camera are all
written against that. There is no 2000-unit far plane here, and there should never be one.

Camera (owned by the camera lane): orthographic, pitch 40, yaw 45, no roll, **26 px per world
unit at 390 wide**, so the visible ground is 15 x 50 units on a 390x844 phone. Near 1, far 200.

## The chain

```
scene (with shadow pass)  ->  glow (bright, blurH, blurV)  ->  film composite
```

Three named passes. The glow pass is three draws inside one pass; the shadow pass happens inside
the scene pass. That is the whole shipped chain, and it is the six passes the performance
contract counts: scene, shadow, bright, blurH, blurV, composite.

| pass | what it does | cost | switch |
| --- | --- | --- | --- |
| `scene` | draws the world and its shadow map | 1 draw + shadow | locked |
| `glow` | renders only layer 1 (fires, windows, embers, torches, muzzle flash) at half res on black, then two separable 9-tap blurs | 3 draws, 2 small targets | `setPass('glow', false)` |
| `film` | ACES tone map, sRGB encode, grade, vignette, grain | 1 full-res draw | locked; each part switches separately |
| `ao` | depth-only ambient occlusion, normals rebuilt from depth derivatives | 1 full-res draw, 10 taps | **opt-in**, `setPass('ao', true)` |
| `smaa` | SMAA 1x | 1 full-res draw | **opt-in**, `setPass('smaa', true)` |
| `grade`, `vignette`, `grain` | the split versions, for when one composite is not enough | 3 full-res draws | `useSplitFilm(true)` |
| `output` | tone map + encode when the film pass is off | 1 full-res draw | automatic |

Tone mapping belongs to the chain, never to the renderer: `renderer.toneMapping` is
`NoToneMapping` in every composed tier. A renderer-level ACES on top of the film pass double-tones
and, at night light levels, that is how a frame goes black.

## The ladder

Chosen at runtime by measurement, not by sniffing the device. The governor watches a rolling
60-frame median and cuts in the order the performance lane measured: **glow, then shadows, then
pixels, then density**. It starts on `high` and steps down; it steps back up only after six
steady windows. `stack.lockTier(name)` pins it, `?tier=high|medium|low|minimal` forces it.

| tier | dpr | passes | shadow | glow | what it gives up |
| --- | --- | --- | --- | --- | --- |
| `high` | 2 | 6 (scene, shadow, bright, blurH, blurV, composite) | 1024 PCF soft, every frame | half res | nothing |
| `medium` | 2 | 3 (scene, shadow, composite) | 1024 PCF soft, every frame | off | the glow only. Same look, no bloom |
| `low` | 1.5 | 2 (scene, composite) | **off**, contact shadows instead | off | the modelled shadow, replaced by a baked contact disc under every object |
| `minimal` | 1 | 1 (no composer at all) | off | off | the shadow *and* the composite: the key is baked into vertex colours and the renderer writes straight to the canvas |

Look invariants: `high` and `medium` keep flat shading, the palette, the modelled shadow and the
warm practicals against the cold key. `low` and `minimal` may lose the modelled shadow but keep
flat shading and the palette, which is why the contact shadow in `low` is not optional and why
`minimal` bakes the key into the vertex colours instead of just turning the lights off.

## Light convention

Light colours are normalised to **unit luminance** by `normaliseLightColor()`. After that, an
intensity is a fraction of the material value the light delivers, not a raw multiplier. Two
consequences worth writing down, because they have already cost one night frame:

- Lambert's 1/pi is in the shader. A directional light at intensity 1.0 delivers 1/pi = 0.32 of
  the material value on a face pointing at it, so full value needs intensity pi.
- A tinted light delivers its own luminance. `#8fa6bd` at 0.85 delivers 0.85 under this
  convention and 0.074 without it.

Any lane that adds a light uses `normaliseLightColor()` and nothing else.

Live lights: **two**. One directional key that casts the only shadow, one hemisphere that models
the cold sky above and the warm ground bounce below. There is no third fill and no ambient: the
face ratios are lit 1.00, side 0.80, shadow 0.55, and an ambient wash breaks them.

## Shadow envelope

The stack owns the envelope, the light lane owns the fit. `stack.shadowFocus` is the fit:
half-size 28 units centred on (0, 0, -25), near 1, far 320, re-fitted every frame by
`fitShadowToFocus()` so the box cannot drift. Map size is a tier value: 1024 on `high` and
`medium`. The light lane fits at 2048; per the performance lane's own measurement that costs 17ms,
while turning shadows off costs 217ms, so map size is the cheap axis and can be raised without
touching anything else.

## Materials: three programs

The performance lane measured that 128 separate materials took a frame from 8 draw calls to 64.
So:

- **one opaque material** (`world`) for every static thing, vertex colours carrying the tone, and
  per-instance colour where a pool needs it;
- **one glow material** (`glow`), additive, unlit, radial falloff, for fires, windows, torches,
  embers and the muzzle flash;
- **one actor material** (`actor`) for skinned raiders.

`metal` is not an exception: the art direction allows no specular anywhere, so the rifle is the
same matte material as the stone. `MeshPhysicalMaterial` and the environment map are still in
`materials.js` and `env.js`, off by default, for a scene that wants them.

**Pack models.** Every Kenney GLB except Nature Kit ships `KHR_materials_unlit`, which ignores
lights entirely. `loaders.js` converts each unlit material to a lit `MeshStandardMaterial`
carrying the same colour, roughness 1, metalness 0, no environment contribution, flat shading on.
Nature Kit models with two or three materials are baked to vertex colours so the whole static
world draws with one vertex-colour material. Colormap atlases get `NearestFilter` and
`NearestMipmapNearestFilter`, because the atlas is flat swatches and linear filtering bleeds one
swatch into its neighbour at UV seams.

## Loaders

```
const entry = await assets.load('assets/models/house.glb');   // { scene, animations, url, triangles, dispose }
const obj   = assets.place(entry);                            // cheap, safe clone (skeletons rebound)
assets.disposeEntry(url);
```

Paths resolve relative to the module, so `file://`, a Pages subpath and a local server all work.
GLB resource paths resolve relative to the model file, so `Textures/colormap.png` next to the
model just loads. Draco, meshopt and KTX2 are handled inside; nothing above this file knows they
exist. Failure is a rejected promise, never a throw on construction, because a missing model must
not take the game down. The parse is cached per URL and placement clones it.

## Animation

Each raider is a real `SkinnedMesh` with its own `AnimationMixer`, started at its own phase, so a
column never marches in lockstep. Animation LOD: off-screen raiders do not tick at all (frustum
tested every frame), raiders past 22 units tick at half rate and past 46 at a third. Clips are
filtered at load to walk, sprint, die and attack-melee: the packs ship 32 clips per character and
we need four.

## Particles

Embers, smoke and torches move in the vertex shader from a seed and one clock uniform: one draw
call each, no per-frame CPU work, nothing allocated. The muzzle flash is one additive quad plus a
short point light.

## Numbers, from a real run

Measured at 390x844, dpr 2, headless Chrome on a software rasteriser (SwiftShader) in the build
container. **The frame times below are not a phone number.** They order the tiers; only a run on
the phone says what the phone does. Draw calls, triangles, programs, textures and pass lists are
real and transferable.

| tier | draw calls | triangles | programs | textures | passes | render targets |
| --- | --- | --- | --- | --- | --- | --- |
| `high` | 40 | 49,121 | 12 | 7 | scene, glow, film | 4 |
| `medium` | 33 | 48,671 | 12 | 7 | scene, film | 2 |
| `low` | 25 | 32,125 | 12 | 7 | scene, film | 2 |
| `minimal` | 20 | 32,000 | 12 | 7 | (direct) | 1 |

Against the performance lane's ceilings: draw calls 80 max / 40 target (**40 at high, under the
target**), triangles 120k max (**49k**), textures 24 MB (**7 x 512 swatch atlases**, about 9 MB
with mips), live lights 2 (**2**), render passes 3 max on the phone tiers (**3 at high, 1 at
minimal**). The one ceiling this overspends is render targets at `high` (4, not 2): two main
buffers plus the two half-res glow buffers. `setPass('glow', false)` brings it to 2 exactly.

## The proof scene and the flags

`?perf=1` puts the numbers in the bottom-right corner: tier, frame ms, p95, draw calls, triangles,
dpr. Off by default; a tap in the bottom-right corner toggles it too, so one look is enough.
`?tier=auto|high|medium|low|minimal` picks or forces a tier. `?render=2d` forces the canvas
fallback. `?intro=0` skips the pull-back from the ridge.

## Extension points

```js
window.R3D.setRig(rig)                    // the light lane's rig: {group, shadowLight, update(dt), setBaked(on)}
window.R3D.addPass(name, {pass, order})   // any lane adds a pass; the chain sorts itself
window.R3D.setPass(name, on)
window.R3D.setQuality(name)               // jump to a tier
window.R3D.lockTier(name)                 // pin the governor
window.R3D.stats()                        // {calls, triangles, programs, textures, ms, p95, dpr, tier, passes, targets}
window.R3D.setCamera(cam)                 // swap camera mid-flight, nothing rebuilds
window.R3D.bench({frames})                // promise of {medianMs, p95Ms, fps, stats}
window.R3D.world.setQuality(tier)         // instance density, LOD bias, contact shadows, bake
```

## The atlas bake: acceptance test

Measured on `town.wall.glb` and `town.roof.high.glb` against the Fantasy Town colormap
(512x512, 8x8 cells of 64px) with `tools/measure-atlas-face.py`:

| model | largest faces | UV window | distinct colours | face value range | cell value range | ratio |
| --- | --- | --- | --- | --- | --- | --- |
| wall | 6 of 6 | 1 x 51 texels | 27 | 0.745..0.800 | 0.710..0.773 | 0.875 |
| roof | 2 of 6 | 1 x 81 texels | 58 | 0.475..0.616 | 0.455..0.604 | 0.947 |
| roof | 4 of 6 | 256 x 90 texels | 247 | 0.580..0.941 | 0.933..0.941 | 46.0 |

So the premise "each face lands inside one band and comes out a single flat colour" is wrong by
value range: these faces span 87 to 95 percent of their cell's range. The flatness is **UV
topology**, and it is visible in the shape of the window rather than its extent:

- the wall's large faces are **1 texel wide** and 51 tall, so colour varies along one axis of the
  face and is exactly constant along the other;
- the roof's large faces are **256 x 90 texels**, a quarter of the atlas, so they cross cell
  boundaries and pick up 247 colours that were never meant to sit on one face;
- some faces are degenerate: the first edge of the first triangle in both models has zero UV
  length, two vertices landing on the same texel.

**Acceptance test for the bake.** Not "the face's range got bigger", because it already is. Both
of these, measured with the tool above:

1. **N >= 8 texels on the short axis of every face's UV window.** Eight, because a wall face is
   about 20-25 px wide on his phone at 26 px per world unit, and a ramp needs roughly one step
   per 2.5 px to read as a gradient rather than as a two-tone edge. Eight texels of a 64 px cell
   spans about six values of the 48-value ramp, which is the smallest count that reads as a
   ramp and the largest that still lets eight faces pack inside one cell, so the atlas size does
   not change. Below four the face reads as a hard line; above about sixteen the cell runs out
   of room to hold a village's worth of faces.
2. **The window stays inside one 64 px cell.** No face may cross a cell boundary, which is the
   roof's failure above.

**The nearest-filter artefact, named so nobody "fixes" it the wrong way.** With a 1-texel-wide
window, `NearestFilter` renders that single step as a hard line across the face. That is not a
reason to go back to linear filtering: linear would blur neighbouring swatches into each other
at every UV seam, which is a worse and more widespread artefact. It is a reason the bake has to
land before the wall is judged on his phone. If a hard line shows up in a screenshot, the answer
is the bake, not the filter.

## The seam: who places what

Two lanes can place things on the board, and only one of them may. **The geometry lane owns what
is on the board. The stack owns how it is drawn.** `js/render/town-source.js` is the only place
the two shapes meet.

### What the geometry lane supplies

One town description, as JSON, in this shape (`normaliseTown()` is tolerant on the way in, strict
on the way out):

```json
{
  "version": 1,
  "board":    { "width": 15, "depth": 50, "cx": 0, "cz": -25 },
  "path":     [ { "x": 0, "z": -50 }, { "x": 1.2, "z": -30 } ],
  "clusters": [ { "id": "c0", "x": -4, "z": -20, "yaw": 0.2,
                  "houses": [ { "slot": 0, "x": -4.6, "z": -19.4, "yaw": 0.3,
                                "scale": 1, "model": "assets/models/house_a.glb",
                                "kind": "house" } ] } ],
  "landmark": { "slot": 0, "x": 0, "z": -25, "yaw": 0, "scale": 1, "model": "assets/models/tower.glb" },
  "props":    [ { "slot": 1, "x": 2, "z": -22, "yaw": 0, "scale": 1, "model": "assets/models/well.glb" } ],
  "trees":    [ { "x": -7, "z": -30, "scale": 1.2, "yaw": 0.4, "variant": 0 } ],
  "fires":    [ { "x": -3, "z": -40, "scale": 1 } ]
}
```

Aliases are accepted so their existing files do not have to change shape: `road` for `path`,
`groups` for `clusters`, `slots` for a cluster's `houses`, `rotationY` for `yaw`, `path` for
`model`, and a flat top-level `houses` array (which becomes one cluster at the board centre).

### What the geometry lane calls

```js
window.R3D.world.setTown(data)          // apply a description now
await window.R3D.world.loadTown(url)    // fetch and apply; a failure keeps the fallback
window.R3D.world.attachAssets(loader)   // so slot `model` paths are drawn, not primitives
```

`model` may be empty. An empty model is not an error: the stack draws its primitive stand-in in
that slot's position, which is why the board is never empty while the packs are still landing.

### Which of my primitives are dead

These exist only so the board draws today. When the town description lands, they are deleted, not
maintained. Do not spend an hour on any of them:

- `houseGeometry()` and the three house variant pools: replaced by `model` entries.
- `coniferGeometry()` and the two tree pools with their ring placement: replaced by `trees[]`.
- `rockGeometry()` and the scattered rock pool: replaced by `props[]` if anyone wants rocks.
- `brazierGeometry()`: replaced by `props[]` plus the `fires[]` positions for the glow.
- `watchPostGeometry()` and `rifleGeometry()`: the stone sill and rifle stay for the ridge intro
  only. In the isometric view the watch post has to be a built structure at the near edge, with
  legs and a platform, and that is a geometry-lane model, not a stone plate.
- `siteMarkerGeometry()`: the build markers, once the design lane has a real marker.
- the ground's baked road (from `this.point()` on the sim's screen positions): replaced by
  `path[]` once the path is real geometry.

### What stays mine, and must not be re-implemented

The renderer and its colour pipeline, the pass chain, the tier ladder and its governor, the
shadow envelope and the fit, the light convention, the material set, the instancing pools, the
loader and the unlit fix, the animation LOD, the particles, the film pass, and the numbers.

## What is deliberately left off for the phone

- **Bloom is not UnrealBloomPass.** Five mips and ten render targets is three of six passes and
  the single biggest item in the performance lane's measurement. Ours is one half-res target pair
  and three draws, and its strength is capped at 0.12 of the light colour at 1.5 units of radius.
- **No ambient occlusion in the shipped chain.** It is there, depth-only, one full-res pass with
  10 taps, and it is the first thing to buy back on a device that has headroom.
- **No SMAA in the shipped chain.** MSAA 4x on the composer target does the anti-aliasing at
  `high` and `medium` without spending a pass. SMAA stays for the case where MSAA is unavailable.
- **No environment map.** IBL at night lifts the shadow faces above the 0.55 ratio and flattens
  the look. `env.js` still builds one from the scene itself when the theme asks for it.
- **No fog.** In an orthographic view, exp2 fog at board density veils the whole board uniformly
  (48 percent at 60 units) instead of receding, so depth cueing comes from the rig and the palette.
- **No distance field shadows, no cascades, no depth of field.** At 15 x 50 units with a fitted
  orthographic shadow box, cascades buy nothing and DOF cannot read in an orthographic projection.
