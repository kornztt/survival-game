# DESIGN.md — EMBERLIGHT: Last Fire of the Isle

## Scout (Open-Source Scout, 2026-12-01)
Compared before writing a line:
- **Voxel Survival** (browser Minecraft clone, Three.js via CDN): seeded noise,
  procedural textures, flat crafting list. Lesson: registries-as-data, seeded world.
  Rejected: CDN load breaks the offline gate; voxel is too heavy for 24h.
- **Mine 2D Survival** (vanilla canvas, paid asset): day/night + torch light
  propagation, WebAudio synth, 15 recipes, quest tracker. Lesson: torch light
  and a visible goal chain are proven fun. Rejected as a base: it is a paid
  asset, not open source to build on — write my own.
- **The Wilds** (Babylon.js 3D, open source): Perlin terrain, harvest/craft,
  animals. Lesson: day/night light shift sells "survival" in one screenshot.
  Rejected: 3D engine weight, weaker readability at 1280x480.
- **Zombie Bugs** (arena shooter, 17 modules): WebAudio synth, module split.
  Lesson: clean module split reads well in a source outline.

Decision: **vanilla Canvas 2D, top-down, zero dependencies, zero network**.
Everything procedural in code; audio synthesized with WebAudio.

## Three mockups (1b) — picked #1
1. **Top-down island, light-is-life (CHOSEN).** One frame shows the whole
   game: island, player, firelight pool, wolves at the dark edge, HUD.
   Readable at 1280x480, dramatic night shots, all competition requirements
   visible in a single screenshot.
2. Side-view Terraria-like platformer. Rejected: inventory + world + threat
   cannot fit one 1280x480 frame; more code for the same judgement surface.
3. First-person voxel. Rejected: CDN banned, WebGL risk, 24h budget.

## Direction (Unslop five lines)
- Product: a 3-night island survival game you can finish in one sitting.
- Character: cold, hungry, stubborn — firelight against a black forest.
- World: a small pine island at dusk; moss, bark, wet stone, woodsmoke.
- Focus: only the firelight is warm and rich; everything else stays quiet
  and dark, so the eye goes to the fire first.
- Signature: **the light pool is the game** — wolves with glowing amber
  eyes circle just outside it, and the pool visibly shrinks as the fire
  starves. No other entry's screenshot will look like night here.

## Tokens (max 5 + tints, no purple gradients, no glows on UI)
- Ink night `#0e1a24`, deep pine `#1d3a2f`, moss `#4a7c59`,
  bark `#6b4a2f`, ember amber `#ffb347` / fire `#ff7a2f`,
  bone `#f2e8d5`, danger `#e5484d`.
- Day sky wash `#cfe8d8`, water `#2f6f7e`, sand `#d9c08a`.
- Type: system stack only (offline). Weights 400/500/700. No emoji labels —
  every icon is drawn (flame, heart, wheat, log, stone).
- Spacing: 4px grid; HUD bars 8px radius, panels 10px; one accent only.

## Layout (1280x480 first, scales to any desktop window)
- Canvas fills the viewport; camera follows the player, world 2400x1600.
- Top-left: HP / hunger / warmth bars with drawn icons.
- Top-center: sun/moon arc dial + DAY N + phase + countdown.
- Top-right: nights survived, wolves slain, wood gathered.
- Bottom-center: hotbar — wood, stone, berry, fiber + axe.
- Right edge: build panel (Campfire / Torch / Wall / Trap) with costs + keys.
- Toasts under the dial; objective line on the title screen only.

## Loop
Day (90s): chop trees, mine rock, pick berries, gather fiber, build.
Feed the campfire (E, 1 wood = +30 fuel). Cook berries at the fire (E).
Night (60s): wolves spawn at the dark edge. They circle the light and rush
in when the fire burns low or the player steps out of it. Axe (click),
traps and walls hold them. Warmth drains outside light; hunger always drains.
Survive to the dawn of Day 4 to win. 3 nights, escalating waves (3/4/5).
Rescue arc (v3): at dawn of day 3 the signal pyre unlocks (key 5,
8 wood · 4 fiber · 2 stone). Stand by it and press E (2 wood) to light
it — a lit pyre counts as light, its smoke column climbs, and the HUD
says RESCUE CALLED. A helicopter comes at the dawn of day 4 and the win
screen becomes RESCUED AT DAWN. Not lighting it still wins the old way:
the rescue is a second road out, never a gate on the first one.

## Screenshots (1280x480, ?shot= + ?seed=, deterministic)
1. `1-rescue.jpg` — day 3 dusk, signal pyre lit: smoke column, helicopter
   with searchlight, wolves ringing the fire, RESCUE CALLED on the HUD.
2. `2-day.jpg` — day 1, campfire built, player chopping, full HUD.
3. `3-night.jpg` — night 1, fire pool, wolves' eyes at the dark edge.
4. `4-dawn.jpg` — victory dawn, Day 4, RESCUED AT DAWN with the helicopter.

## Anti-AI-slop checks (1c)
No Inter, no purple gradients, no glowing buttons, no serif headline with
one italic word, no four stat cards in a row, no "Welcome back!" copy,
no looping decorative animation. The fire flickers; the UI does not.
