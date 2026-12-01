# EMBERLIGHT — Last Fire of the Isle

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/kornztt/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/kornztt/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A complete, original survival game for the [best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) competition on make.fun. It plays offline in a desktop browser from static files — no network, no account, no build step.

**The idea:** you are the last survivor on a small pine island, and the
campfire is the only safe ground. By day you chop trees, mine rock, pick
berries and gather fiber, and build campfires, torches, walls and spike
traps. At night wolves with glowing amber eyes slip out of the dark and
circle the firelight — they rush in when the fire burns low, or when you
step out of the light. On later nights a storm rolls in: rain eats the
fire 2.5× as fast and chills you outside the light, and each lightning
flash lights the wolves up for a heartbeat. Warmth drains in the dark,
hunger always drains. Keep the fire fed for three nights and see the
dawn of day 4 — or, from day 3, build a signal pyre and light it to call
a rescue helicopter, which comes at dawn and flies you home.

**Play it:** open `game/index.html` in desktop Chrome, or serve the folder
with any static server (e.g. `python3 -m http.server` from `game/`).

**Controls:** WASD / arrows move · Click chop, mine, pick, attack ·
E feed the fire / roast berries / light the signal pyre · Q eat a berry ·
1–5 select a building, click to place it · P pause · M mute ·
R restart after the end.

**What is in the game**

- A seeded island (same `?seed=` gives the same trees, rocks and bushes):
  forest, rock outcrops, berry bushes, a pond, sandy shore.
- A real day/night cycle with a sun/moon dial: 90 seconds of day,
  60 of night, three nights to survive.
- Health, hunger and warmth readouts; warmth drains outside the light.
- A small inventory (wood, stone, berry, fiber) and an axe.
- Gathering (chop, mine, pick, gather) and building (campfire, torch,
  wood wall, spike trap, signal pyre) — campfires burn wood and must
  be fed; the signal pyre unlocks on day 3 and, once lit, calls a
  rescue helicopter for the dawn of day 4.
- Wolves that circle the firelight, lunge, chew through walls and die
  to traps; escalating waves, 3 / 4 / 5 wolves.
- A storm system: rain rolls in partway through each night, burning
  campfire fuel 2.5× as fast and chilling you outside the light; lightning
  flashes reveal the wolves, and thunder rolls with each strike.
- Synthesized WebAudio sound (chop, howl, fire crackle, hurt, win/lose)
  — no audio files. Seeded deterministic screenshots via `?shot=`.

**Screenshots** (`screenshots/`, 1280×480, real renders of the game's own
code): day 3 dusk with the signal pyre lit, smoke column, rescue
helicopter and wolves ringing the fire (cover), day 1 gathering and
building, night 1 with wolves at the edge of the firelight, victory dawn
of day 4 — RESCUED AT DAWN.

**Files:** `main.ts` (Node 22 entry, writes `game/`, `screenshots/` and
`dossier.json` to the output directory) · `game/` (the game) ·
`screenshots/` · `DESIGN.md` (references, mockups, palette) · MIT license.

Built from scratch for this competition — no copied game, no copied code,
no commercial assets.
