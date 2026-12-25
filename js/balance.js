// THE WATCH - balance data. Every number the night economy runs on lives here.
// Nothing in the engine may hardcode a cartridge, a raider, a cost or a band again.
// docs/balance.md explains each figure and the evidence behind it.
window.BAL = {
  version: 'v1 2026-12-26',

  // ---- the currency -------------------------------------------------------
  // One cartridge = one shot. Cartridges are the only thing you spend, and the
  // only thing a defense costs. There is no second resource.
  cartridge: { shotCost: 1 },

  // ---- the shot -----------------------------------------------------------
  shot: {
    killLock: 0.86,        // reticle lock needed for a kill
    grazeLock: 0.55,       // reticle lock needed for a graze
    breathMs: 2400,        // hold length that empties the lungs
    regenMs: 1100,         // empty to full, off the trigger
    pressBreath: 0.25,     // cannot start a hold below this
    gaspGrazeP: 0.22,      // firing with empty lungs: graze chance, else miss
    slowmo: 0.34           // world time while exhaling
  },

  // ---- the raider ---------------------------------------------------------
  raider: {
    hp: 1,
    speedJitter: [0.85, 1.25],
    laneJitter: 0.15,      // half-width of the lane band, fraction of screen width
    staggerSlow: 0.45,     // a grazed raider's speed multiplier
    staggerMs: 6000        // how long a graze holds them back
  },

  // ---- the town -----------------------------------------------------------
  // The town is the scoreboard. Nine houses, lit or dark, carried across four nights:
  // the four rows of the record are the four nights. What you save is what you kept.
  houses: {
    count: 9,
    burnsToLose: 4,        // a fourth house inside one night is a rout: the night ends there
    townFloor: 3,          // fewer than this still lit and the watch is over
    burnMs: 1800,          // a house burns down over this long
    persistent: true       // a burnt house stays dark into the next night
  },

  // ---- the defenses -------------------------------------------------------
  // band: half-extents in fractions of viewport width / height.
  // charges: how many raiders it can stop before it is spent. 0 = never spent.
  defenses: {
    stake: {
      cost: 2, charges: 3, exposureSec: 0.45,
      band: { halfW: 0.175, halfH: 0.032 },
      label: 'stake line'
    },
    trench: {
      cost: 2, charges: 0, slow: 0.25,
      band: { halfW: 0.240, halfH: 0.070 },
      label: 'trench'
    },
    mine: {
      cost: 3, charges: 1,
      radius: 0.340,        // blast radius, fraction of viewport width
      triggerCount: 3,      // rings when this many raiders are inside
      lastChanceH: 0.030,   // or when one raider is this close to the town line
      label: 'bell-mine'
    }
  },

  // ---- the nights ---------------------------------------------------------
  // cartridges: powder on the sill at the bell.
  // raiders: how many come up the pass.
  // gapSec: seconds between spawns [min, max].
  // speed: fraction of screen height per second.
  nights: [
    { n: 1, cartridges: 8, raiders: 5, gapSec: [1.20, 1.60], speed: 0.028,
      note: 'a scouting party, sparse and slow: enough powder to shoot them all twice' },
    { n: 2, cartridges: 10, raiders: 10, gapSec: [1.00, 1.40], speed: 0.036,
      note: 'one more raider than cartridge: shooting alone starts to leak a house' },
    { n: 3, cartridges: 12, raiders: 11, gapSec: [0.85, 1.15], speed: 0.040,
      note: 'one cartridge, one raider, and they come quicker: a graze is a lost house' },
    { n: 4, cartridges: 15, raiders: 13, gapSec: [0.55, 0.80], speed: 0.046,
      note: 'the whole tribe at once: the wave is shorter than the powder, so the powder has to become walls' }
  ]
};
