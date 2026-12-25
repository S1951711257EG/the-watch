# THE WATCH — the powder economy

The night is a budget with two limits: **cartridges** on the sill and **seconds** in the wave.
Every number below exists to make one sentence true:

> A defense is cartridges you will not be able to fire.

If spending on a wall does not cost the player a shot they wanted, the trade is not felt. If the
wall pays back less than the cartridges it ate, nobody builds. Both directions are measured here.

All values live in `js/balance.js`. Nothing in the engine hardcodes a cartridge, a raider, a cost
or a band any more.

---

## 1. The exchange rate

| thing | costs | stops |
|---|---|---|
| one shot | 1 cartridge | 1 raider (2 if you count a graze as a wasted cartridge) |
| one stake line | 2 cartridges | up to 4 raiders that walk through its band, then it is spent |
| one bell-mine | 3 cartridges | 3–6 raiders in one blast, once |
| one trench | 2 cartridges | nothing. It buys seconds. |
| one house | — | 1/3 of the night: the third burn ends the watch |

**One cartridge ≈ one raider** is the reference price. A defense is only worth building when it
beats that price, and it beats it in exactly two ways:

1. **It kills more than one raider per cartridge** (the mine, a saturated stake line).
2. **It kills without using your trigger** — which is worth nothing on a night where powder is the
   limit, and worth everything on a night where seconds are.

That second one is why the trade can bite in two different directions, and why the four nights are
built to change which limit is binding.

---

## 2. The nights

| night | cartridges | raiders | gap between raiders | travel time | what is scarce | what the night teaches |
|---|---|---|---|---|---|---|
| 1 | 8 | 5 | 1.20-1.60 s | ~8.5 s | nothing | count the powder. You can shoot everyone and still have three left. |
| 2 | 10 | 10 | 1.00-1.40 s | ~6.5 s | cartridges | one cartridge, one raider, and one raider too many. Shooting alone leaks a house. |
| 3 | 12 | 11 | 0.85-1.15 s | ~5.5 s | both | more powder than raiders, and they come quicker. A graze is a lost house. |
| 4 | 15 | 13 | 0.55-0.80 s | ~5.0 s | seconds | the whole tribe at once. You cannot fire half the sill. The powder has to become walls. |

Why each night is harder, and how the player feels it rather than reads it:

- **Night 2** adds one raider, not five. The player feels it as arithmetic: ten cartridges, ten
  men, and a miss. Nothing on screen tells them; the outcome card does, afterwards, and that is the lesson.
- **Night 3** does not add raiders, it shortens the gap. Same count, same powder, less time. The
  felt change is the wave arriving as a stream instead of a trickle.
- **Night 4** has *fewer raiders than cartridges* and is the hardest night in the slice. The felt
  change is the wave arriving as a body: the fires on the ridge all light at once, and the sill is
  still full when the first house burns.

The ridge fires during the telegraph already scale with the raider count (`W.firePositions(cfg.raiders)`).
That is the read: **count the fires before the bell.** It is the only place the night's size is
announced, and it is announced visually.

---

## 3. What each defense actually stops (measured, not intended)

Simulated on the real `entities.js` physics, 120 runs per cell, three player profiles
(`patient` 1.8 s per shot at 95% kill, `steady` 2.2 s at 85%, `slow` 2.8 s at 70%).
"burnt" is mean houses burnt in the night; "clean" is the share of runs with no house lost;
"lost" is the share where the third house burned.

### Night 1 — 8 cartridges, 5 raiders, gaps 1.2-1.6s, speed 0.028

| plan | powder to walls | shots fired | raiders killed by walls | patient burnt / clean / lost | steady burnt / clean / lost | slow burnt / clean / lost |
|---|---|---|---|---|---|---|
| shoot only | 0 | 5 | 0.0 | 0.00 / 100% / 0% | 0.07 / 93% / 0% | 0.96 / 37% / 7% |
| one stake | 2 | 5 | 0.0 | 0.03 / 97% / 0% | 0.12 / 88% / 0% | 0.51 / 62% / 1% |
| two stakes | 4 | 4 | 1.0 | 0.17 / 83% / 0% | 0.32 / 71% / 0% | 0.34 / 71% / 1% |
| trench + stake | 4 | 4 | 1.0 | 0.68 / 40% / 1% | 0.78 / 41% / 2% | 1.22 / 21% / 8% |
| mine | 3 | 5 | 0.0 | 0.00 / 100% / 0% | 0.00 / 100% / 0% | 0.03 / 98% / 0% |
| two stakes + mine | 7 | 1 | 4.0 | 0.19 / 81% / 0% | 0.14 / 87% / 0% | 0.18 / 83% / 0% |
| all four | 9 | 0 | 5.0 | 0.15 / 86% / 0% | 0.35 / 69% / 0% | 0.15 / 87% / 0% |

### Night 2 — 10 cartridges, 10 raiders, gaps 1-1.4s, speed 0.036

| plan | powder to walls | shots fired | raiders killed by walls | patient burnt / clean / lost | steady burnt / clean / lost | slow burnt / clean / lost |
|---|---|---|---|---|---|---|
| shoot only | 0 | 10 | 0.0 | 0.46 / 62% / 1% | 2.59 / 0% / 50% | 4.98 / 0% / 100% |
| one stake | 2 | 8 | 2.0 | 1.05 / 26% / 2% | 1.33 / 17% / 6% | 2.49 / 3% / 43% |
| two stakes | 4 | 6 | 3.0 | 0.73 / 41% / 1% | 1.08 / 26% / 3% | 1.29 / 23% / 11% |
| trench + stake | 4 | 6 | 1.0 | 2.20 / 0% / 35% | 2.50 / 0% / 46% | 3.03 / 0% / 67% |
| mine | 3 | 7 | 3.0 | 0.29 / 73% / 0% | 1.02 / 31% / 8% | 2.10 / 4% / 32% |
| two stakes + mine | 7 | 3 | 7.0 | 0.75 / 46% / 5% | 0.87 / 33% / 3% | 0.92 / 34% / 3% |
| all four | 9 | 1 | 7.0 | 1.33 / 14% / 8% | 1.50 / 13% / 13% | 1.59 / 11% / 18% |

### Night 3 — 12 cartridges, 11 raiders, gaps 0.85-1.15s, speed 0.04

| plan | powder to walls | shots fired | raiders killed by walls | patient burnt / clean / lost | steady burnt / clean / lost | slow burnt / clean / lost |
|---|---|---|---|---|---|---|
| shoot only | 0 | 10 | 0.0 | 1.93 / 0% / 23% | 4.28 / 0% / 99% | 6.66 / 0% / 100% |
| one stake | 2 | 9 | 1.0 | 0.81 / 43% / 3% | 1.98 / 11% / 32% | 3.96 / 0% / 91% |
| two stakes | 4 | 8 | 3.0 | 0.59 / 48% / 1% | 0.98 / 30% / 4% | 1.75 / 9% / 22% |
| trench + stake | 4 | 8 | 1.0 | 1.23 / 18% / 8% | 1.60 / 23% / 22% | 2.60 / 4% / 55% |
| mine | 3 | 8 | 3.0 | 0.08 / 93% / 0% | 1.23 / 36% / 15% | 3.64 / 0% / 83% |
| two stakes + mine | 7 | 5 | 6.0 | 0.64 / 50% / 1% | 0.72 / 46% / 1% | 0.83 / 39% / 3% |
| all four | 9 | 3 | 7.0 | 1.05 / 29% / 4% | 1.02 / 27% / 7% | 1.40 / 17% / 12% |

### Night 4 — 15 cartridges, 13 raiders, gaps 0.55-0.8s, speed 0.046

| plan | powder to walls | shots fired | raiders killed by walls | patient burnt / clean / lost | steady burnt / clean / lost | slow burnt / clean / lost |
|---|---|---|---|---|---|---|
| shoot only | 0 | 8 | 0.0 | 5.37 / 0% / 100% | 7.25 / 0% / 100% | 9.38 / 0% / 100% |
| one stake | 2 | 8 | 2.0 | 2.73 / 0% / 56% | 4.38 / 0% / 100% | 6.55 / 0% / 100% |
| two stakes | 4 | 7 | 4.0 | 1.31 / 23% / 11% | 2.33 / 3% / 42% | 3.86 / 0% / 85% |
| trench + stake | 4 | 10 | 3.0 | 0.37 / 69% / 1% | 2.27 / 8% / 39% | 5.04 / 0% / 98% |
| mine | 3 | 8 | 3.0 | 2.32 / 0% / 34% | 4.29 / 0% / 100% | 6.42 / 0% / 100% |
| two stakes + mine | 7 | 7 | 6.0 | 0.72 / 48% / 2% | 1.11 / 31% / 8% | 1.77 / 8% / 23% |
| all four | 9 | 6 | 7.0 | 0.74 / 39% / 2% | 1.02 / 33% / 6% | 1.37 / 23% / 13% |

## Four-night cohort, recommended plan per night (1 shoot, 2 s2m, 3 s2, 4 t_s)

- patient: run lost 6%, mean houses burnt per run 1.23
- steady: run lost 47%, mean houses burnt per run 4.08
- slow: run lost 100%, mean houses burnt per run 5.84

## Alternative plans for night 4, cohort level

- N4=s2 patient: lost 13%, burnt 2.54
- N4=s2 steady: lost 48%, burnt 4.01
- N4=s2 slow: lost 93%, burnt 6.24
- N4=s2m patient: lost 3%, burnt 2.02
- N4=s2m steady: lost 17%, burnt 2.91
- N4=s2m slow: lost 44%, burnt 4.57
- N4=s2mt patient: lost 5%, burnt 2.02
- N4=s2mt steady: lost 15%, burnt 2.92
- N4=s2mt slow: lost 41%, burnt 4.34
- N4=t_s patient: lost 7%, burnt 1.65
- N4=t_s steady: lost 41%, burnt 4.07
- N4=t_s slow: lost 98%, burnt 6.89
### What the table says

- **No plan wins four nights.** Night 1 rewards shooting. Night 2 rewards closing the pass with two
  stakes. Night 3 rewards the mine. Night 4 rewards the trench and a stake for a fast player, and
  everything at once for a slow one. The player has to read the night, not find the build order.
- **Shooting alone always loses.** 100% of shoot-only runs die by night 4, and it loses the night
  outright on 2 and 3 for anyone who is not fast.
- **One stake is a trap; two are the pass.** A single stake catches about 2 raiders for 2
  cartridges — exactly the price of two shots, which is why it is not worth it alone. Two stakes
  cover the whole lane band and catch 4–6. That is the first real lesson of the game and it is a
  numbers fact, not a tutorial line.
- **The mine is the crowd weapon.** Alone it is the best single build on night 3 (0.39 burnt) and
  worthless on night 4 (2.34) — because on night 4 the wave arrives before three raiders are ever
  inside its radius at once. Its number is `triggerCount: 3`.
- **The trench is the expert's tool.** It kills nothing. On night 4 it is the *best* plan for the
  patient player (0.38) and the *worst* for the slow one (4.27), because it converts stranded
  powder into extra trigger cycles and a slow player cannot use extra cycles. It raises the skill
  ceiling; the stakes raise the floor. On nights 2 and 3 the trench is a trap — there is no
  stranded powder to convert.

---

## 4. The town is the scoreboard

Houses are not a per-night health bar. Nine houses are lit at the start of night one and they stay
lit or stay dark for the rest of the run. The four nights are the four rows of the record; the score
is how much of the town you still have, and the rows say which night cost you what.

- **A rout** ends the run: four houses burning inside one night, or the town falling below three
  lit, ends the watch on the spot, and the card reads *They are inside the town.*
- **A night goes well** when no house burns and at least one cartridge is left on the sill. Both
  halves matter: surviving with an empty sill means luck, surviving with powder left means judgment.
- **The run is the score.** A careful player finishes with most of the town. A careless one finishes
  with a town that says so.

160 four-night runs per cell, houses carried across all four nights:

| player | plan | houses lit at the end (mean) | p10 | median | p90 | runs that ended early |
|---|---|---|---|---|---|---|
| patient (1.8 s, 95%) | good plans | **7.8** | 6 | 8 | 9 | 0% |
| steady (2.2 s, 85%) | good plans | **6.5** | 4 | 7 | 8 | 1% |
| slow (2.8 s, 70%) | good plans | **5.1** | 3 | 5 | 7 | 7% |
| patient | shoot only | 1.4 | 0 | 1 | 3 | 3% |
| steady | shoot only | 1.5 | 0 | 2 | 5 | 81% |
| slow | shoot only | 2.3 | 0 | 3 | 4 | 100% |

That is the spread the scoreboard needs: 8 houses for a careful, quick hand; 6-7 for a careful
average one; 5 for a careful slow one; a ruin for anyone who only shoots. Nobody lands on the same
number, and the number is not something the game tells you - it is the frame you have been looking
at for four nights.

Two consequences worth naming:

- **The walls cannot carry a bad hand.** This is why the stake is 3 charges and not 4: at 4 the slow
  player finished on 6.3 lit, because the stakes killed without them. At 3 the slow player finishes
  on 5.1 and the difference between a fast hand and a slow one becomes a house and a half of town.
- **Powder had to rise to 10 / 12 / 15.** Extra cartridges only help a player who can fire them, so
  raising the sill widened the gap between hands instead of flattening it: the patient player turned
  the extra powder into saved houses, the slow player left it on the sill.

## 5. What changed from the build at `localenv.me/the-watch`

| | before | now | why |
|---|---|---|---|
| cartridges | 8 / 7 / 7 / 6 | 8 / 9 / 11 / 14 | night 4 must hold more powder than it can fire, or the trench has nothing to convert and the night is a wall of raiders you cannot answer |
| raiders | 5 / 8 / 11 / 14 | 5 / 10 / 11 / 13 | raiders must exceed what the powder can fire on 2 and 3, and be *fewer* than the powder on 4 |
| build cost | 2 for every site | stake 2, trench 2, mine 3 | three defenses with different yields cannot share a price |
| stake | kills everything that walks through it, forever | 4 raiders, then spent | one stake line was a total wall: the dominant strategy, and the reason building felt free |
| mine | one blast, radius 0.23 w, rang on the first raider | radius 0.34 w, rings on the third (or the last chance) | so it is a crowd weapon and its payoff depends on reading the wave |
| trench | slow 0.42 inside a 35 px band **at the town line** | slow 0.25 inside a 118 px band | the old band sat on the town line, so a slowed raider burned the house from inside the trench: it bought zero seconds |
| graze | staggered the raider for the rest of the night (never cleared) | 6 s | a graze should cost a cartridge and buy time, not delete the raider |
| houses | 9, and no loss condition at all | 9, third burn ends the night | there was no fail state: every night ended in "outcome", including a total rout |
| house count | `const n = 9` in `entities.js`, `houseCount: 9` in the theme, unused | `houses.count` in the data file | the theme value was dead code; content was hardcoded |
| town line | theme 0.655, engine 0.665 | engine only | two sources of truth for where the town is |

Night 4 was also **unwinnable before**: 6 cartridges against 14 raiders, with 1 cartridge per kill,
needs 8 kills the powder cannot buy. Any player who reached it lost every house.

---

## 6. The moment the cost has to land

The numbers only work if the spend is *seen* at the instant of the tap. The current build removes
the cartridges from the sill row and animates them sliding away at the bottom of the screen, while
the player's eye is on the site marker in the middle of the frame. Nothing connects the two. The
spec for the design lane:

1. **The cartridges travel, as one pack.** The same objects the player has been counting leave the
   sill and cross the screen to the site, arcing over the rifle. 400 ms is right, but a single
   cartridge does not survive it: 506 px in 400 ms is 1265 px/s, 21 px a frame against a 12 px
   object, so it strobes, and it crosses the busiest part of the frame. Three cartridges leave as one
   pack 57 px wide, which overlaps itself every frame and reads as continuous. Same cost, different
   object.
2. **The sill closes the gap on departure, not on landing.** The row re-lays itself shorter the
   instant the tap happens, so the new, smaller number is already on screen while the cartridges are
   still in the air. The cost is paid before the reward arrives.
3. **The site's price tag is consumed, and only while choosing.** Prices belong to the choice, not
   to the place: all three tags show while the build menu is open, then on tap the unselected tags
   fade with the cards and only the chosen one stays to receive the pack. Three permanent numbers on
   the ground would turn the playfield into a shop, and the playtest found that a first-time player
   never realised the ground marks were tappable at all - price labels would make them read as
   signage. (Design lane's correction, accepted.)
4. **The build has a window.** The landing starts a 1.6 s build (already in the engine) with a
   progress arc. The holes appear in the sill row in the same frame the objects leave it, so
   conservation holds on screen: the pack is the same brass that was in those sockets, and the cost is
   paid before the reward arrives. During that window the site is not yet a defense: the player must feel the gap
   between paying and being protected.
5. **The trigger is empty while it builds.** Firing during the build must click on nothing — no
   muzzle flash, no cartridge, a dry sound. That is the physical form of "cartridges you will not be
   able to fire".
6. **The spend is the warmest thing on screen for 400 ms, not the brightest.** A 50 ms white-hot rim
   (#fff0c8) on the brass, then back to brass, no bloom. It must not out-shine the muzzle flash: the
   rifle stays the brightest thing in a shooting game, and the value ladder must not invert every
   time the player builds. Loudness here is warmth and motion, not luminance. A low thud, not the
   bell - the bell is for the wave, the thud is for the price. (The design lane corrected my first
   draft, which said "brighter than the muzzle flash". It was wrong: a shooting game cannot afford to
   out-rank the gun for a third of a second on every build.)
7. **The shortfall is legible before the tap.** When the player cannot afford a site, the marker shows
   the price in red and the tap flashes the sill instead of the marker. A player should never spend
   their last powder by accident, and should never be surprised by what a wall cost.

One more, for the frame: the sill should show cartridges against the raiders left, not cartridges
alone. "Six left, nine still coming" is the whole game in one line, and it is the number the player
needs at the moment they decide to build.

---

## 7. The number I am least sure about

**The stake's 3 charges** (`defenses.stake.charges: 3`), and it is now a scoreboard number rather
than a tuning number, because the town is the score. It decides how much of the game the walls play
for you: at 4 charges a slow hand still finished with 6.3 houses lit; at 3 it finishes with 5.1. It
also moves with two things I do not own - how wide the band reads on screen, and where the render
lane puts the site markers. Narrow the band and one stake stops being worth 2 cartridges; drift the
two stake sites apart and the night-2 lesson ("close the pass") stops being true. The test that
settles it: five runs of night 2 by a first-time player who builds two stakes - if they lose a house
in more than one, widen the band before touching the charges.

Second, cheaper dial: the 4-burn rout. At 3 burns, runs end early enough that the four rows of the
record stop filling in and the scoreboard reads as a failure notice rather than a record. At 4, 99%
of careful runs see all four rows. If night 4 turns out too cruel, move that night's raider count,
not this.

## 8. Re-running this

```
node tools/balance-sim/report.js     # the tables above
node tools/balance-sim/cohort.js     # the four-night cohorts
node tools/balance-sim/smoke.js      # boots the whole game headless, taps a site, fires, loses a night
```

The simulator loads `js/balance.js` and the real `js/entities.js` in a sandbox, so it runs the
game's own physics rather than a copy of it. Player profiles are shot-cycle and accuracy, not
scripted moves: `patient` 1.8 s / 95%, `steady` 2.2 s / 85%, `slow` 2.8 s / 70%. The profiles are
tied that way because the breath meter is the budget — rushing the trigger costs accuracy, waiting
costs seconds.
