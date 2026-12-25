# Art slots

Drop a PNG here and it replaces the drawn placeholder. No code change, no build step.
Missing file = the procedural version in `js/world.js`, `js/entities.js`, `js/hud.js`, `js/aim.js` draws instead.
Both `assets/<slot>.png` and `assets/<kebab-case>.png` are tried (e.g. `ridgeFar.png` or `ridge-far.png`).

Transparent PNGs, 2x for a 390x844 screen (stage is 780x1688). Sprites are drawn centred on their
point; for the raider the point is the feet, so keep the feet at the bottom edge of the image.

## Background plates (drawn once into the cached base layer)

| slot | size px | covers (fraction of screen height) |
|---|---|---|
| `sky` | 780 x 675 | 0 – 0.40, stars included |
| `ridgeFar` | 780 x 270 | 0.22 – 0.38, distant ridge silhouette |
| `ridgeMid` | 780 x 170 | 0.29 – 0.39, nearer ridge |
| `pass` | 780 x 490 | 0.372 – 0.662, valley floor and the corridor the raiders walk |
| `treeline` | 780 x 100 | 0.340 – 0.400, pines along the treeline (fires sit on top) |
| `town` | 780 x 170 | 0.636 – 0.736, town backdrop behind the houses |
| `nearSlope` | 780 x 80 | 0.720 – 0.768, the dark slope below the town |
| `sill` | 780 x 390 | 0.768 – 1.0, the sill and everything under the thumb |

## Live sprites

| slot | size px | notes |
|---|---|---|
| `fire` | 96 x 96 | one treeline fire, drawn per fire, alpha follows wave intensity |
| `raider` | 120 x 220 | feet at bottom edge; scaled by depth, drawn rotated when falling |
| `house` | 120 x 120 | one lit house |
| `houseBurning` | 120 x 140 | house on fire |
| `houseDark` | 120 x 120 | burnt house |
| `siteStake` | 96 x 96 | unbuilt site marker: stake line |
| `siteTrench` | 96 x 96 | unbuilt site marker: trench |
| `siteMine` | 96 x 96 | unbuilt site marker: bell-mine |
| `defStake` | 140 x 60 | built stake line |
| `defTrench` | 140 x 40 | built trench |
| `defMine` | 100 x 80 | built bell-mine |
| `cartridge` | 64 x 96 | one cartridge on the sill |
| `bell` | 120 x 120 | the bell |
| `flask` | 120 x 120 | drawn in the bell's place when present (the breath) |
| `rifle` | 620 x 160 | foreground rifle, bottom left |
| `reticle` | 160 x 160 | the aiming reticle |

A slot file that is present but the wrong shape is still used: the game stretches it to the box above.
