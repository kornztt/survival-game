// EMBERLIGHT — configuration. Every tunable number lives here so the
// balance can be read (and argued with) in one place.
export const CFG = {
  worldW: 2400,
  worldH: 1600,
  // Island is an ellipse centred in the world; outside it is water.
  islandCX: 1200,
  islandCY: 800,
  islandRX: 1050,
  islandRY: 650,
  pond: { x: 820, y: 560, rx: 190, ry: 120 },

  playerSpeed: 205,
  playerRadius: 16,
  interactRange: 105,
  axeDamage: 25,
  axeCooldown: 0.45,
  axeArc: 1.15, // radians either side of aim

  dayLength: 90, // seconds of daylight
  nightLength: 60, // seconds of night
  nightsToWin: 3,

  hungerDrain: 100 / 260, // per second; ~260s from full to empty
  warmthDrainNight: 3.2, // per second outside light at night
  warmthRefillLight: 9, // per second inside light
  warmthRefillDay: 1.5, // per second in daylight
  starveHpDrain: 2,
  freezeHpDrain: 3,

  berryHunger: 12,
  roastHunger: 30,
  roastHeal: 8,
  roastCostBerries: 2,

  fireBurnPerSec: 0.55, // fuel points per second
  fireFuelPerWood: 30,
  fireMaxFuel: 100,
  fireLightBase: 90,
  fireLightPerFuel: 1.4, // radius = base + fuel * this (max 230)
  torchLight: 115,

  // Storm weather: rain rolls in partway through each night. Rain burns
  // campfire fuel faster and chills you outside the light; lightning
  // flashes light the wolves up for a heartbeat.
  stormStartAfter: 12, // seconds into the night before the storm arrives
  stormLength: 26, // seconds the storm lasts
  rainFuelMult: 2.5, // campfire burn rate multiplier in rain
  rainWarmthMult: 1.5, // warmth drain multiplier outside light in rain
  lightningEveryMin: 3.5, // seconds between bolts (min)
  lightningEveryMax: 6.5, // (max)

  // Signal pyre: unlocked on day 3, a second way to win. Building it is
  // cheap-ish; lighting it costs wood, and it burns bright enough to
  // count as light — the helicopter only comes for a lit pyre.
  signalLight: 200, // light radius of a lit signal pyre
  signalLightWood: 2, // wood to light the pyre

  wolfHp: 50,
  wolfSpeed: 95,
  wolfBite: 10,
  wolfBiteCooldown: 1.0,
  wolfCount: (night) => 2 + night, // night 1 -> 3 wolves, etc.
  trapDamage: 40,
  wallHp: 120,

  costs: {
    campfire: { wood: 5, stone: 3 },
    torch: { wood: 2, fiber: 1 },
    wall: { wood: 4 },
    trap: { wood: 3, stone: 2 },
    signal: { wood: 8, fiber: 4, stone: 2 },
  },

  // World dressing counts (seeded).
  treeCount: 46,
  rockCount: 20,
  bushCount: 16,
  tuftCount: 90,
  flowerCount: 40,
};
