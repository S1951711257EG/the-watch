# THE WATCH — gameplay slice

One night on the ridge above a mountain town. Hold anywhere to exhale (time slows, the frame
narrows, the reticle drifts onto the nearest raider), release to fire and spend a cartridge.
Tap a marked site to spend two cartridges on a defense. Raiders that reach the town burn a house.
Four nights, each harder.

## Run

Static, no build step: open `index.html` (works from `file://` or any static host).
`standalone/the-watch.html` is the same game as a single self-contained file.

## Look

The look is data: `js/theme.js` holds the palette, the fonts, the type scale, the composition
(horizon, path, town line, sill line, powder row, bell, rifle, the four sites) and the draw order,
plus the asset slot for every element. Dropping a PNG into `assets/` replaces that element's
placeholder; `assets/README.md` lists the slot names and sizes. A further art pass is a file swap
or a theme edit, not a rewrite.

## Structure

- `js/config.js` — nights, cartridges per night, site positions, palette
- `js/world.js` — sky, ridges, treeline, fires, the pass, the sill, the rifle
- `js/entities.js` — houses, raiders, defenses and their simulation
- `js/aim.js` — the exhale: breath, slow-motion, magnetism, lock, scatter
- `js/hud.js` — cartridges on the sill, the bell, site markers, night card
- `js/game.js` — loop, input (tap vs hold), night flow

Rendering is Canvas 2D with flat plates and baked glows: no 3D lighting, no bloom.
Touch first; pointer events make it work with a mouse on a laptop.
