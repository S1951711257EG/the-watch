# THE WATCH: sound

Every sound the game makes, what it is, where it came from, what it costs. Nothing here is
required to understand the game: every event it carries also reads on screen. Sound is the
second telling, never the first.

**23 files, 439 KB total** (227 KB of that is the 32 s night bed). Budget was 1.5 MB.

Mono, 44.1 kHz, Vorbis. Mixed for a phone speaker first: every file keeps at least 30% of its
energy in 300 Hz - 4 kHz, where a phone speaker actually works, and nothing depends on
sub-bass to be heard. One dynamic compressor on the master bus keeps a rifle and a bell
struck together from clipping.

## How the game calls it

```html
<script src="js/audio.js"></script>   <!-- before js/game.js -->
```

```js
SND.play('rifle');                    // one-shot, name only, never a path
SND.play('raider_step', {pan: -0.4}); // optional gain / rate / pan
SND.loop('night_bed');                // start a loop (fades in)
SND.loop('fire_distant', {gain: 0.6});// level follows the wave intensity
SND.stop('house_burn');               // fade out
SND.march(true);                      // raider footfalls on a cadence
SND.toggleMute();                     // what the menu chip calls
```

The module loads `assets/audio/manifest.json` and nothing else. It never throws: if the
manifest is missing, the browser blocks audio, or a file fails to decode, every call is a
no-op and the game plays silent.

## The events, in priority order

### The rifle

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `rifle` | One shot. A close crack with a tail off the far ridge. | `rifle.ogg` | 2.30 s | 22 KB | 1.0 |

### The breath

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `breath_in` | Drawing the breath in as the thumb presses. | `breath_in.ogg` | 0.62 s | 8 KB | 0.21 |
| `breath_out` | The release, an instant before the shot. | `breath_out.ogg` | 0.66 s | 8 KB | 0.35 |
| `gasp` | Out of air: a ragged catch when the breath ran out. | `gasp.ogg` | 0.53 s | 7 KB | 0.33 |

### The cartridge

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `cartridge` | A cartridge spent, small and mechanical. | `cartridge.ogg` | 0.37 s | 6 KB | 0.45 |
| `empty` | The chamber is empty: a dry, dead click. | `empty.ogg` | 0.45 s | 5 KB | 1.0 |

### The bell

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `bell_warn` | One strike. Something is moving on the pass. | `bell_warn.ogg` | 3.10 s | 8 KB | 0.62 |
| `bell_alarm` | Four strikes, unevenly spaced. The town is in danger. | `bell_alarm.ogg` | 5.20 s | 14 KB | 0.62 |

### Fire

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `fire_ignite` | The treeline taking light, distant. | `fire_ignite.ogg` | 1.10 s | 9 KB | 0.42 |
| `fire_distant` | Loop. The fires along the treeline, a bed under everything. | `fire_distant.ogg` (loop) | 3.00 s | 18 KB | 0.43 |
| `house_ignite` | A house catching, close and ugly. | `house_ignite.ogg` | 1.10 s | 10 KB | 0.94 |
| `house_burn` | Loop. A house burning. | `house_burn.ogg` (loop) | 3.00 s | 22 KB | 0.52 |

### The raiders

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `raider_step` | A boot on stone. Three takes, played at random. | `raider_step_a.ogg`, `raider_step_b.ogg`, `raider_step_c.ogg` | 0.10 / 0.11 / 0.11 | 12 KB | 0.19 |
| `raider_die` | One of them falls. Weight and cloth, nothing gory. | `raider_die.ogg` | 0.85 s | 6 KB | 0.6 |

### The defenses

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `mine_blast` | A bell-mine going off. | `mine_blast.ogg` | 1.40 s | 10 KB | 1.0 |
| `build_stake` | A stake line driven into the ground. | `build_stake.ogg` | 0.85 s | 6 KB | 0.93 |
| `build_trench` | A trench dug, two scoops. | `build_trench.ogg` | 0.95 s | 10 KB | 0.62 |
| `build_mine` | A bell-mine armed: latch, then a small tick. | `build_mine.ogg` | 0.70 s | 6 KB | 0.46 |

### The night

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `night_bed` | Loop. Wind, distant water, insects. Quiet enough to run for ten minutes. | `night_bed.ogg` (loop) | 32.00 s | 227 KB | 0.15 |
| `night_end` | The night closes. | `night_end.ogg` | 3.60 s | 21 KB | 0.69 |

### Interface

| event | what it is | file | length | size | gain |
|---|---|---|---|---|---|
| `ui_tap` | Menu and mute chip. | `ui_tap.ogg` | 0.06 s | 4 KB | 0.26 |

## Where each sound came from

- **rifle** (Gunshots): Black Powder.wav, first shot cut at 0.72 s, high-pass 45 Hz, +2.5 dB at 1.8 kHz, convolved with a synthesised valley tail (early reflections at 115/287/605/930 ms, 1.7 s decay), dry 0.92 / wet 0.55, 2.3 s, peak -1.5 dBFS.
- **breath_in** (Breathing Tired): Breathing Tired.wav, first intake (0.10-0.72 s), high-pass 120 Hz, low-pass 9 kHz, soft 160 ms rise.
- **breath_out** (Breathing Tired): Breathing Tired.wav, the deeper sigh (2.44-3.10 s), high-pass 90 Hz, +2 dB at 420 Hz, 30 ms rise.
- **gasp** (Breathing Tired): First intake sped up 1.18x, soft saturation, high-pass 160 Hz.
- **cartridge** (RPG Audio): RPG Audio metalClick.ogg, high-pass 220 Hz, 50 ms fade.
- **empty** (RPG Audio, Impact Sounds (1.0)): metalLatch.ogg over impactSoft_medium_003.ogg, 20 ms apart, high-pass 180/260 Hz, low-pass 5.2/6.5 kHz.
- **bell_warn** (Synthesised for this game): Synthesised iron bell, fundamental 330 Hz, twelve inharmonic partials, 3.1 s decay, strike transient 2.2-7 kHz.
- **bell_alarm** (Synthesised for this game): The same bell struck at 0.00 / 0.52 / 1.04 / 2.10 s, four seeds and four detunings so no two strikes match.
- **mine_blast** (Synthesised for this game): Synthesised: 95-38 Hz pitch-drop body, band-passed noise crack, 330 Hz bell ring, 1.4 s.
- **fire_ignite** (Fire Crackling, Impact Sounds (1.0)): Fire Crackling 0.35-1.35 s under a 300 ms rise, high-pass 220 Hz, plus a light wood tick at 0.10 s.
- **fire_distant** (Fire Crackling): Fire Crackling, high-pass 180 Hz / low-pass 2.6 kHz, crossfaded to a seamless 3 s loop.
- **house_ignite** (Fire Crackling, Impact Sounds (1.0)): Fire Crackling 1.6-2.6 s, high-pass 350 Hz, +3 dB at 1.3 kHz, plus a heavy timber break at 0 s.
- **house_burn** (Fire Crackling): Fire Crackling, high-pass 250 Hz, +3.5 dB at 1.5 kHz, low rumble mixed under it, seamless 3 s loop.
- **raider_step** (Impact Sounds (1.0)): Impact Sounds footstep_concrete_000/002/004.ogg, high-pass 140 Hz, low-pass 7 kHz, trimmed to 0.10 s.
- **raider_die** (Impact Sounds (1.0), RPG Audio): impactSoft_heavy_002.ogg (high-pass 220 Hz) over cloth2.ogg at 30 ms, 0.85 s.
- **build_stake** (Impact Sounds (1.0)): impactWood_heavy_001.ogg plus a hammer blow (impactMining_002.ogg) at 0.19 s, both high-pass 260 Hz and lifted at 1.3-1.5 kHz.
- **build_trench** (Shovel Sound): Shovel Sound, two scoops 0.30 s apart, high-pass 150 Hz, low-pass 7.5 kHz.
- **build_mine** (RPG Audio, Synthesised for this game): RPG Audio metalLatch.ogg plus a small synthesised 520 Hz bell tick at 0.10 s.
- **night_bed** (wind whoosh loop, Crickets Ambient Noise - loopable, Sea and river wave sounds): wind whoosh loop (high-pass 60 Hz / low-pass 3.2 kHz, 5 s seamless loop, 11 s swell) + crickets (two decorrelated offsets) + river (low-pass 900 Hz), crossfaded to a seamless 32 s loop.
- **night_end** (Synthesised for this game): Synthesised 300 Hz bell over a 75 Hz body and a short 0.6-3 kHz swell, 3.6 s.
- **ui_tap** (UI SFX Set): UI SFX click1.ogg, high-pass 380 Hz, low-pass 9 kHz, 55 ms.

## The mix

`gain` in the manifest is what the module multiplies the file by; it is the mix, and it is
data, so it can be changed without touching code. Every file is peak-normalised, so the rifle
sits on top at peak -1.5 dBFS and gain 1.0 (it cannot go higher without clipping); the beds
sit 20-24 dB under it so ten minutes of night is not fatigue.

| event | measured RMS | target after gain | peak |
|---|---|---|---|
| `rifle` | -31.0 dB | -31.0 dB | -1.5 dB |
| `breath_in` | -16.5 dB | -30.1 dB | -2.0 dB |
| `breath_out` | -17.8 dB | -26.9 dB | -2.0 dB |
| `gasp` | -16.5 dB | -26.1 dB | -2.0 dB |
| `cartridge` | -27.0 dB | -33.9 dB | -2.0 dB |
| `empty` | -28.3 dB | -28.3 dB | -2.0 dB |
| `bell_warn` | -21.9 dB | -26.1 dB | -2.0 dB |
| `bell_alarm` | -18.8 dB | -23.0 dB | -2.0 dB |
| `mine_blast` | -22.5 dB | -22.5 dB | -1.5 dB |
| `fire_ignite` | -28.4 dB | -35.9 dB | -2.0 dB |
| `fire_distant` | -30.7 dB | -38.0 dB | -3.0 dB |
| `house_ignite` | -29.5 dB | -30.0 dB | -1.8 dB |
| `house_burn` | -28.3 dB | -34.0 dB | -3.0 dB |
| `raider_step` | -21.5 dB | -35.9 dB | -3.0 dB |
| `raider_die` | -25.6 dB | -30.0 dB | -2.0 dB |
| `build_stake` | -27.4 dB | -28.0 dB | -2.0 dB |
| `build_trench` | -25.9 dB | -30.1 dB | -2.0 dB |
| `build_mine` | -25.2 dB | -31.9 dB | -2.0 dB |
| `night_bed` | -21.3 dB | -37.8 dB | -6.0 dB |
| `night_end` | -22.8 dB | -26.0 dB | -2.0 dB |
| `ui_tap` | -22.2 dB | -33.9 dB | -3.0 dB |

## What is synthesised, and why

The bell, the bell-mine and the closing sound of the night are written here, not sampled: no
CC0 bell recording turned up that could carry two meanings (one strike, then a pattern), and a
struck bell is cheap to model honestly: twelve inharmonic partials with their own decays and a
strike transient. The valley tail on the rifle is a synthesised impulse response for the same
reason: the recording is dry, and the game needs the tail to say how far the valley is.

Everything else is a recording, cut and mixed.

## Not done, and known weak points

- The two breaths are two takes of one tired-breathing recording, shaped in opposite
  directions (bright intake, dark release) rather than a true in-out pair. If it reads as
  two breaths instead of one gesture, the fix is a purpose-recorded pair, not more EQ.
- No sound for a raider reaching a house before it burns (the burn is the event); add one
  only if playtesting says the moment is missed.
- `standalone/the-watch.html` is one file and cannot reach these; the module no-ops there.

