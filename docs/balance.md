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
| 1 | 8 | 5 | 1.20–1.60 s | ~8.5 s | nothing | count the powder. You can shoot everyone and still have three left. |
| 2 | 9 | 10 | 1.00–1.40 s | ~6.5 s | cartridges | one more raider than cartridge. Shooting alone leaks a house. |
| 3 | 11 | 11 | 0.85–1.15 s | ~5.5 s | both | one cartridge, one raider, and they come quicker. A graze is a lost house. |
| 4 | 14 | 13 | 0.55–0.80 s | ~5.0 s | seconds | the whole tribe at once. You cannot fire half the sill. The powder has to become walls. |

Why each night is harder, and how the player feels it rather than reads it:

- **Night 2** adds one raider, not five. The player feels it as arithmetic: nine cartridges, ten
  men. Nothing on screen tells them; the outcome card does, afterwards, and that is the lesson.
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

### Night 1 — 8 cartridges, 5 raiders

| plan | powder to walls | shots fired | killed by walls | patient burnt/clean/lost | steady | slow |
|---|---|---|---|---|---|---|
| shoot only | 0 | 5 | 0 | 0.00 / 100% / 0% | 0.05 / 96% / 0% | 0.97 / 39% / 8% |
| one stake | 2 | 5 | 0 | 0.03 / 98% / 0% | 0.13 / 88% / 0% | 0.47 / 66% / 1% |
| two stakes | 4 | 4 | 1 | 0.24 / 77% / 0% | 0.26 / 78% / 0% | 0.26 / 77% / 0% |
| mine | 3 | 5 | 0 | 0.00 / 100% / 0% | 0.00 / 100% / 0% | 0.03 / 98% / 0% |
| trench + stake | 4 | 4 | 1 | 0.59 / 47% / 1% | 0.97 / 27% / 3% | 1.18 / 25% / 7% |

### Night 2 — 9 cartridges, 10 raiders

| plan | powder to walls | shots fired | killed by walls | patient | steady | slow |
|---|---|---|---|---|---|---|
| shoot only | 0 | 9 | 0 | 1.38 / 0% / 4% | 2.63 / 0% / 52% | 5.04 / 0% / 100% |
| one stake | 2 | 7 | 2 | 1.73 / 6% / 20% | 2.00 / 8% / 25% | 2.28 / 6% / 43% |
| two stakes | 4 | 5 | 5 | 0.82 / 37% / 4% | 1.02 / 29% / 6% | 1.08 / 33% / 8% |
| mine | 3 | 6 | 3 | 1.23 / 0% / 2% | 1.88 / 0% / 20% | 2.73 / 0% / 53% |
| two stakes + mine | 7 | 2 | 7 | 0.72 / 46% / 3% | 0.93 / 29% / 3% | 1.03 / 29% / 3% |
| trench + stake | 4 | 5 | 3 | 2.82 / 0% / 58% | 3.03 / 0% / 63% | 3.43 / 0% / 72% |

### Night 3 — 11 cartridges, 11 raiders

| plan | powder to walls | shots fired | killed by walls | patient | steady | slow |
|---|---|---|---|---|---|---|
| shoot only | 0 | 10 | 0 | 1.94 / 0% / 17% | 4.30 / 0% / 100% | 6.60 / 0% / 100% |
| one stake | 2 | 9 | 1 | 0.75 / 43% / 2% | 1.91 / 9% / 26% | 3.47 / 0% / 77% |
| two stakes | 4 | 7 | 4 | 0.78 / 40% / 2% | 1.00 / 33% / 6% | 1.19 / 30% / 13% |
| mine | 3 | 8 | 3 | 0.39 / 68% / 1% | 1.35 / 29% / 17% | 3.64 / 0% / 83% |
| two stakes + mine | 7 | 4 | 6 | 0.63 / 52% / 1% | 0.78 / 38% / 0% | 1.01 / 31% / 6% |
| all four | 9 | 2 | 9 | 1.01 / 29% / 4% | 0.97 / 34% / 5% | 1.09 / 24% / 6% |

### Night 4 — 14 cartridges, 13 raiders

| plan | powder to walls | shots fired | killed by walls | patient | steady | slow |
|---|---|---|---|---|---|---|
| shoot only | 0 | 8 | 0 | 5.40 / 0% / 100% | 7.28 / 0% / 100% | 9.41 / 0% / 100% |
| one stake | 2 | 8 | 2 | 2.20 / 3% / 42% | 3.82 / 0% / 86% | 5.72 / 0% / 100% |
| two stakes | 4 | 7 | 6 | 1.22 / 26% / 12% | 1.69 / 16% / 24% | 2.67 / 2% / 52% |
| trench + stake | 4 | 10 | 3 | **0.38 / 72% / 2%** | 1.54 / 21% / 19% | 4.27 / 0% / 88% |
| mine | 3 | 9 | 3 | 2.34 / 0% / 33% | 4.30 / 0% / 99% | 6.38 / 0% / 100% |
| two stakes + mine | 7 | 7 | 6 | 0.57 / 55% / 0% | 1.13 / 32% / 9% | 1.28 / 19% / 8% |
| all four | 9 | 5 | 8 | 0.70 / 43% / 0% | 0.95 / 28% / 3% | 1.21 / 18% / 8% |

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

## 4. Failure and success

- **A house** is worth a third of the night. Three houses burning inside one night ends the watch
  (`houses.burnsToLose: 3`). A house is rebuilt by morning: the night is what you lose, not the run's
  stock of houses. This keeps a mediocre night survivable and still makes each burn cost something
  visible on the card.
- **The night is lost** at the third burn: the outcome card reads *They are inside the town.* and
  the tap starts the slice again at night one.
- **A night goes well** when no house burns **and** at least one cartridge is left on the sill. Both
  halves matter: surviving with an empty sill means the town was saved by luck, and surviving with
  powder left means the player spent well. The card reports both lines; the "went well" state should
  be a distinct card treatment (gold rule, no smoke), which is the design lane's call.

Run-level, from 200 four-night runs with the best plan per night:

| player | run lost | mean houses burnt per run |
|---|---|---|
| patient (1.8 s, 95%) | 7% | 1.7 |
| steady (2.2 s, 85%) | 9% | 2.4 |
| slow (2.8 s, 70%) | 23% | 3.0 |
| any of them, shooting only | 100% | 4.7–7.2 |

---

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

1. **The cartridges travel.** The same objects the player has been counting leave the sill and cross
   the screen to the site, arcing over the rifle. 400 ms. They are not a counter decrementing; they
   are two brass objects in flight, and the player watches them go.
2. **The sill closes the gap on departure, not on landing.** The row re-lays itself shorter the
   instant the tap happens, so the new, smaller number is already on screen while the cartridges are
   still in the air. The cost is paid before the reward arrives.
3. **The site's price tag is consumed.** Each marker shows its own price in cartridges on the ground
   (2 / 2 / 3, different per defense). Those objects vanish as the incoming ones land. A player who
   taps a 3-cartridge mine sees three leave and three arrive.
4. **The build has a window.** The landing starts a 1.6 s build (already in the engine) with a
   progress arc. During that window the site is not yet a defense: the player must feel the gap
   between paying and being protected.
5. **The trigger is empty while it builds.** Firing during the build must click on nothing — no
   muzzle flash, no cartridge, a dry sound. That is the physical form of "cartridges you will not be
   able to fire".
6. **The loudest thing on screen for 400 ms is the spend, not the shot.** Brighter than the muzzle
   flash, with a low thud rather than a bell. The bell is for the wave; the thud is for the price.
7. **The shortfall is legible before the tap.** When the player cannot afford a site, the marker shows
   the price in red and the tap flashes the sill instead of the marker. A player should never spend
   their last powder by accident, and should never be surprised by what a wall cost.

One more, for the frame: the sill should show cartridges against the raiders left, not cartridges
alone. "Six left, nine still coming" is the whole game in one line, and it is the number the player
needs at the moment they decide to build.

---

## 7. The number I am least sure about

**The stake's four charges** (`defenses.stake.charges: 4`). The stake's real yield is limited by
traffic, not by its charges, so its price-to-yield ratio moves with two things I do not own: the
width of its band on screen and where the render lane puts the site markers. If the band ends up
narrower, one stake catches one raider and stops being worth 2 cartridges at all; if the two stake
sites drift apart, the pair stops covering the lane and the night-2 lesson ("close the pass") stops
being true. The test that settles it: five runs of night 2 by a first-time player who builds two
stakes — if they lose a house in more than one of the five, widen the band before touching the
charges.

Second, less uncertain: the 3-burn loss threshold. At 4 burns, run loss falls to 2% / 3% / 10% and
the slice stops having teeth; at 3 it is 7% / 9% / 23%. If the first playtests say night 4 is too
cruel, move this before moving any raider count — it is the cheapest dial and it does not touch the
economy.

---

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
