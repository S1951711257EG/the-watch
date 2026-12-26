# THE WATCH - asset licences

Every pack below was downloaded and opened, and its licence was read twice: on the pack page header at kenney.nl, and again in the `License.txt` shipped inside the zip. Both are quoted. Checked 26 December 2026.

No pack here is paid, shareware, "free for personal use", or a mirror. Nothing was taken from a search result or a third-party copy. Kenney asks for credit but does not require it; THE WATCH credits him in the repo credits file anyway.

## Licence table

| Pack | Version | Author | Licence | Commercial use | Source URL read | Licence file inside the zip |
| --- | --- | --- | --- | --- | --- | --- |
| Nature Kit | 2.1 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/nature-kit | `License.txt`: "Nature Kit (2.1), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |
| Fantasy Town Kit | 2.0 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/fantasy-town-kit | `License.txt`: "Fantasy Town Kit (2.0), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |
| Castle Kit | 2.0 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/castle-kit | `License.txt`: "Castle Kit (2.0), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |
| Tower Defense Kit | 2.1 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/tower-defense-kit | `License.txt`: "Tower Defense Kit (2.1), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |
| Survival Kit | 2.0 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/survival-kit | `License.txt`: "Survival Kit (2.0), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |
| Graveyard Kit | 5.0 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/graveyard-kit | `License.txt`: "Graveyard Kit (5.0), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |
| Mini Dungeon | 2.0 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/mini-dungeon | `License.txt`: "Mini Dungeon (2.0), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |
| Mini Characters | 2.0 | Kenney (www.kenney.nl) | Creative Commons Zero (CC0 1.0) | Yes, explicit | https://kenney.nl/assets/mini-characters | `License.txt`: "Mini Characters (2.0), created/distributed by Kenney (www.kenney.nl) ... License: (Creative Commons Zero, CC0) http://creativecommons.org/publicdomain/zero/1.0/ ... free to use in personal, educational and commercial projects" |

## What CC0 means for us

CC0 1.0 is a public-domain dedication: no attribution required, no share-alike, no non-commercial clause, no restriction on modification or on selling the game. We can ship THE WATCH on the App Store and Play Store with these models, modify them, and keep the modified files closed. The only thing we owe Kenney is the courtesy credit, which we are giving.

## Packs downloaded but not used in the selection

These are in hand and also CC0, kept as spares: Furniture Kit, Animated Characters Protagonists, Blocky Characters, Foliage Pack (2D sprites), Particle Pack (2D), Smoke Particles (2D), UI Pack (2D), Game Icons, Game Icons Expansion (2D). The 2D packs are the source for embers, smoke and HUD icons.

## Third-party assets not from Kenney

| Asset | File | Author | Licence | Commercial use | Source URL read | Date |
| --- | --- | --- | --- | --- | --- | --- |
| Bell, church bell, 779 tris. Checked and **not used**; the bell we ship is our own build, recorded in the paragraph below | not committed; inspected in the pack download | Poly Pizza community upload | Creative Commons Zero (CC0 1.0) | Yes, public domain dedication | https://poly.pizza/m/cILuaO115Y | 26 December 2026 |

The bell's licence was read on its own model page, which reports `"Licence":"CC0 1.0"`, and the file itself came from the page's own model URL, not a mirror. It is the only third-party asset that cleared the licence check, and it was still not used.

The bell we ship is `models/town/town.bell.glb`: 244 triangles, no texture, one vertex-coloured material, generator `THE WATCH pieces (built for Instinct)`. It is our own build, it comes from no pack and no upload, and no third-party licence attaches to it. That is why the row above records the Quaternius bell as checked and not used rather than as a source.

Seven CC-BY 3.0 bells were inspected and rejected; they are listed in INVENTORY.md with their triangle counts. Nothing in the shipped library carries an attribution requirement beyond Kenney's optional credit.

---

# Provenance of the pieces built for THE WATCH

## Sourced

| Asset | Author | Licence | Used for |
| --- | --- | --- | --- |
| Fantasy Town Kit (`wall`, `wall-door`, `wall-window-small`, `roof-gable`, `chimney`) | Kenney, kenney.nl/assets/fantasy-town-kit | CC0 1.0 | The six walls, roof and chimney of the houses. `house-intact.glb` is those modules assembled at pack scale; `house-burnt.glb` is the same modules with the roof burned off, colours remapped and rubble added. |
| Fantasy Town Kit (`fence`) | Kenney | CC0 1.0 | Scale reference in the trench preview frame only. Not baked into any shipped piece. |
| Tower Defense Kit (`selection-a`) | Kenney | CC0 1.0 | The pack's own ground marker, used as the comparison model in the build-marker preview frame only. Not baked into any shipped piece. |

Kenney geometry is CC0, so it may be redistributed and modified freely; the modifications we made
to it are ours.

## Built for THE WATCH (ours)

These are not third-party assets. They were built for this project and belong to it. No attribution
is required and no external licence applies; this entry exists so the provenance is on the record
rather than left as a gap.

| File | What it is | Tris | Provenance |
| --- | --- | --- | --- |
| `bell.glb` | warning bell: brass bell, yoke, braced wooden frame, stone footing | 244 | built by us from scratch |
| `trench.glb` | cut trench: earth banks, plank revetment, stakes, spoil heap, hand-cut near berm | 460 | built by us from scratch |
| `house-burnt.glb` | the Fantasy Town house burned out | 1058 | built by us: Kenney wall modules (CC0) retained unmodified in shape, roof replaced with a burnt frame, colours remapped to char, rubble and fallen beams added |
| `marker-corner.glb` | build-marker corner piece | 48 | built by us from scratch |
| `marker-edge.glb` | build-marker edge piece | 36 | built by us from scratch |
| `marker-flag.glb` | build-marker flag | 34 | built by us from scratch |
| `marker-assembled.glb` | all nine marker pieces laid out for a 2x2 site | 370 | built by us from scratch |
| `house-intact.glb` | the unburnt house, for reference and for the preview pair | 782 | Kenney Fantasy Town Kit modules, assembled (CC0 1.0) |

## Checked and not used

* **Quaternius "Medieval Village" bell** (CC0, poly.pizza/m/cILuaO115Y). Exists and is free, but the
  model is 779 triangles and carries Quaternius's own palette, with no yoke or frame. It fails the
  triangle budget and would not sit in the Kenney palette, so the bell was built instead.
* **Kenney packs**: no bell in any pack we have (Nature, Fantasy Town, Castle, Tower Defense,
  Survival, Graveyard, Mini Characters). Searched by model name, not by eye.
* **Trench and build marker**: no CC0 model found in the Kenney packs or on the free-asset sites we
  checked; both built.

## Palette provenance

Every colour in the pieces we built is sampled from a Kenney colormap or from Ahmed's reference art. No invented colours. The two authored ramps in the table are the only exceptions to "sampled from the pack", and both are recorded with where they came from.

| Role | Hex | Sampled from |
| --- | --- | --- |
| wood light / post / trim / dark | `d28b69` `cc8665` `b87758` `7a4a3a` | Fantasy Town posts, overhang, roof trim |
| plank | `cf7a55` | Survival Kit fence |
| plaster | `f2e2c8` -> `c9ab84` | authored cream ramp, block at atlas x120-187 y8-75. Replaces the pack's blue wall infill `adb5d9` `8d93b1`, which is still in the atlas and still used by the window glass |
| chimney brick | `a9683c` -> `7c4b2e` | authored brick ramp, block at atlas x188-255 y8-75, taken from the brick in Ahmed's reference art `8f552f` |
| stone | `7d8298` `62687f` | Fantasy Town pillar-stone |
| brass | `ffbc50` `ff9a33` | Fantasy Town gold ramp |
| earth / sand | `f2bf99` `e2a781` `d79871` `c87451` `875541` | Fantasy Town sand and dirt ramp |
| char | `38383d` `4f5260` `7a4a3a` | pack's dark neutrals + darkest warm |
| marker flag | `60c2ac` | pack teal-green |
