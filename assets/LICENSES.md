# Asset licences

All model and 2D packs in `assets/packs/` are by **Kenney** (kenney.nl), released under **CC0 1.0**
(public domain). CC0 needs no attribution; we credit Kenney anyway, as he asks.

Downloaded 2026-12-26 from kenney.nl with the pack's own download link. Each pack keeps its
original `License.txt` beside the files it came with.

| pack | author | licence | source | contents |
|---|---|---|---|---|
| animated-characters-protagonists | Kenney | CC0 1.0 | https://kenney.nl/assets/animated-characters-protagonists | 14 GLB, 1.9 MB |
| blocky-characters | Kenney | CC0 1.0 | https://kenney.nl/assets/blocky-characters | 18 GLB, 2.2 MB |
| castle-kit | Kenney | CC0 1.0 | https://kenney.nl/assets/castle-kit | 76 GLB, 2.0 MB |
| fantasy-town-kit | Kenney | CC0 1.0 | https://kenney.nl/assets/fantasy-town-kit | 167 GLB, 2.4 MB |
| foliage-pack | Kenney | CC0 1.0 | https://kenney.nl/assets/foliage-pack | 216 PNG, 1.1 MB |
| furniture-kit | Kenney | CC0 1.0 | https://kenney.nl/assets/furniture-kit | 140 GLB, 1.9 MB |
| game-icons | Kenney | CC0 1.0 | https://kenney.nl/assets/game-icons | 424 PNG, 3.5 MB |
| game-icons-expansion | Kenney | CC0 1.0 | https://kenney.nl/assets/game-icons-expansion | 788 PNG, 6.3 MB |
| graveyard-kit | Kenney | CC0 1.0 | https://kenney.nl/assets/graveyard-kit | 91 GLB, 3.2 MB |
| mini-characters | Kenney | CC0 1.0 | https://kenney.nl/assets/mini-characters | 43 GLB, 5.3 MB |
| mini-dungeon | Kenney | CC0 1.0 | https://kenney.nl/assets/mini-dungeon | 30 GLB, 0.9 MB |
| nature-kit | Kenney | CC0 1.0 | https://kenney.nl/assets/nature-kit | 329 GLB, 2.9 MB |
| particle-pack | Kenney | CC0 1.0 | https://kenney.nl/assets/particle-pack | 192 PNG, 9.2 MB |
| smoke-particles | Kenney | CC0 1.0 | https://kenney.nl/assets/smoke-particles | 77 PNG, 5.6 MB |
| survival-kit | Kenney | CC0 1.0 | https://kenney.nl/assets/survival-kit | 80 GLB, 1.2 MB |
| tower-defense-kit | Kenney | CC0 1.0 | https://kenney.nl/assets/tower-defense-kit | 160 GLB, 5.5 MB |
| ui-pack | Kenney | CC0 1.0 | https://kenney.nl/assets/ui-pack | 868 PNG, 0.6 MB |

Models are kept as `assets/packs/<pack>/gltf/*.glb` with `Textures/colormap.png` alongside them,
because the GLBs reference that path relative to themselves. Nothing was flattened.
Kenney's GLBs use KHR_materials_unlit; the render loader converts them, and no material patching
happens in game code.
