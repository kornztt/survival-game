// EMBERLIGHT — game state and rules. Pure logic over world.js data;
// all drawing lives in render.js, all sound in audio.js.
import { CFG } from './config.js';
import { clamp, dist, TAU } from './random.js';
import { genWorld, onIsland, fireAt, lightAt, nearestFire, canBuildAt, addParticles, addFloater, updateParticles, updateBushes, clampToWorld } from './world.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import { Renderer } from './render.js';
import { applyShot } from './shots.js';

export class Game {
  constructor(canvas, seed = 1) {
    this.canvas = canvas;
    this.input = new Input(canvas);
    this.audio = new AudioSys();
    this.renderer = new Renderer(canvas);
    this.seed = seed;
    this.reset(seed);
    this.state = 'title'; // title | playing | paused | over | won
    this.startFlash = true;
    this.shotMode = null;
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    const seedParam = Number(params.get('seed'));
    if (seedParam) this.seed = seedParam;
    if (shot) {
      this.shotMode = shot;
      applyShot(this, shot, this.seed);
    }
  }

  reset(seed) {
    this.world = genWorld(seed);
    this.player = {
      x: CFG.islandCX,
      y: CFG.islandCY + 40,
      hp: 100,
      hunger: 100,
      warmth: 100,
      aim: -Math.PI / 2,
      swingT: 0,
      hurtT: 0,
      moving: false,
    };
    this.inv = { wood: 0, stone: 0, berry: 2, fiber: 0 };
    this.day = 1;
    this.phase = 'day';
    this.phaseT = CFG.dayLength; // seconds left in this phase
    this.dayFrac = 0;
    this.duskFactor = 0;
    this.nightsSurvived = 0;
    this.wolvesSlain = 0;
    this.stats = { wood: 0, stone: 0, berry: 0, fiber: 0, eaten: 0, built: 0 };
    this.toasts = [];
    this.buildSel = null;
    this.contextHint = null;
    this.camera = { x: 0, y: 0 };
    this.deathReason = '';
    this.time = 0;
    this.nightSpawned = false;
    this.howlAt = 0;
    // Rescue arc: the signal pyre unlocks at dawn of day 3. Build it,
    // light it with wood, and a helicopter comes at the dawn of day 4.
    // Lighting it is a second way to win; surviving without it still wins.
    this.rescueUnlocked = false;
    this.rescueCalled = false;
    this.rescued = false;
    this.heli = null;
    // Storm weather: rain + lightning, only at night (see updateWeather).
    this.weather = { raining: false, flash: 0, bolt: null, bolts: 0, nextBolt: 0 };
  }

  // --- helpers --------------------------------------------------------
  get phaseTotal() {
    return this.phase === 'day' ? CFG.dayLength : CFG.nightLength;
  }

  toast(text, color = '#f2e8d5', life = 3) {
    this.toasts.push({ text, color, life });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  canAfford(kind) {
    const c = CFG.costs[kind];
    return Object.entries(c).every(([k, v]) => this.inv[k] >= v);
  }

  canPlaceBuild(x, y) {
    if (!this.buildSel) return false;
    return canBuildAt(this.world, x, y, this.buildSel);
  }

  // --- flow -----------------------------------------------------------
  start() {
    this.audio.ensure();
    this.state = 'playing';
    this.toast('Day 1 — gather wood and stone, build a campfire before dark', '#ffb347', 4);
  }

  win() {
    this.state = 'won';
    this.audio.win();
  }

  die(reason) {
    this.state = 'over';
    this.deathReason = reason;
    this.audio.lose();
  }

  togglePause() {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
  }

  // --- per-frame update ----------------------------------------------
  update(dt) {
    this.time += dt;
    if (this.state === 'title') {
      this.updateCamera(dt);
      updateParticles(this.world, dt);
      return;
    }
    if (this.state !== 'playing') return;

    // Clock: day -> night -> next day. duskFactor eases over the last 8s.
    this.phaseT -= dt;
    const total = CFG.dayLength + CFG.nightLength;
    const elapsed = this.phase === 'day' ? CFG.dayLength - this.phaseT : CFG.dayLength + (CFG.nightLength - this.phaseT);
    this.dayFrac = clamp(elapsed / total, 0, 1);
    const edge = this.phase === 'day' ? CFG.dayLength - this.phaseT : CFG.nightLength - this.phaseT;
    const target = this.phase === 'night' ? 1 : edge > CFG.dayLength - 8 ? (edge - (CFG.dayLength - 8)) / 8 : 0;
    this.duskFactor += (target - this.duskFactor) * Math.min(1, dt * 2);
    if (this.phaseT <= 0) this.advancePhase();

    // Storm weather: rain rolls in partway through the night.
    this.updateWeather(dt);

    const p = this.player;
    p.swingT = Math.max(0, p.swingT - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);

    // Movement.
    const mv = this.input.moveVector();
    p.moving = mv.x !== 0 || mv.y !== 0;
    if (p.moving) {
      const nx = p.x + mv.x * CFG.playerSpeed * dt;
      const ny = p.y + mv.y * CFG.playerSpeed * dt;
      const c = clampToWorld(nx, ny, CFG.playerRadius + 4);
      if (this.walkable(c.x, c.y)) {
        p.x = c.x;
        p.y = c.y;
      }
    }

    // Aim follows the mouse.
    const mx = this.input.mouse.x + this.camera.x;
    const my = this.input.mouse.y + this.camera.y;
    if (dist(mx, my, p.x, p.y) > 4) p.aim = Math.atan2(my - p.y, mx - p.x);

    // Hunger always drains; warmth depends on light and phase.
    p.hunger = Math.max(0, p.hunger - CFG.hungerDrain * dt);
    if (p.hunger <= 0) p.hp -= CFG.starveHpDrain * dt;
    const inLight = lightAt(this.world, p.x, p.y);
    if (this.phase === 'night' && !inLight) {
      // Rain chills you faster outside the light.
      p.warmth = Math.max(0, p.warmth - CFG.warmthDrainNight * (this.weather.raining ? CFG.rainWarmthMult : 1) * dt);
    } else if (inLight) p.warmth = Math.min(100, p.warmth + CFG.warmthRefillLight * dt);
    else if (this.phase === 'day') p.warmth = Math.min(100, p.warmth + CFG.warmthRefillDay * dt);
    if (p.warmth <= 0) p.hp -= CFG.freezeHpDrain * dt;
    if (p.hp <= 0) {
      this.die(p.hunger <= 0 ? 'Starved on the cold shore — eat before your belly empties.' : 'Froze in the dark beyond the firelight.');
      return;
    }

    // Campfires burn fuel; an empty fire goes out. Rain burns it 2.5x
    // faster — the storm turns feeding the fire into the night's job.
    let anyFire = false;
    for (const s of this.world.structures) {
      if (s.kind !== 'campfire') continue;
      if (s.fuel > 0) {
        anyFire = true;
        s.fuel = Math.max(0, s.fuel - CFG.fireBurnPerSec * (this.weather.raining ? CFG.rainFuelMult : 1) * dt);
        if (Math.random() < dt * 6) {
          addParticles(this.world, s.x + (Math.random() - 0.5) * 14, s.y - 8, 1, Math.random() < 0.5 ? '#ffb347' : '#ff7a2f', 26, 0.9, 2.5);
        }
      }
    }
    this.audio.update(dt, anyFire);

    // Context action: feed the fire / cook, when standing by a campfire.
    // The signal pyre takes priority for E while it is unlit: lighting
    // it is the one action that cannot wait until after the fire is fed.
    const signal = this.world.structures.find((s) => s.kind === 'signal' && !s.lit && dist(p.x, p.y, s.x, s.y) < 120);
    const fire = nearestFire(this.world, p.x, p.y, 120);
    this.contextHint = null;
    if (signal && this.rescueUnlocked) {
      this.contextHint = this.inv.wood >= CFG.signalLightWood ? `E — light the signal pyre (${CFG.signalLightWood} wood)` : 'Need 2 wood to light the signal pyre';
      if (this.input.pressed('KeyE')) this.lightSignal(signal);
    } else if (fire) {
      if (fire.fuel <= 0) this.contextHint = 'E — relight the fire (2 wood)';
      else if (fire.fuel < 60 && this.inv.wood > 0) this.contextHint = this.weather.raining ? 'E — feed the fire (rain burns it fast)' : 'E — feed the fire (+30 fuel)';
      else if (this.inv.berry >= CFG.roastCostBerries) this.contextHint = 'E — roast berries (2 berries)';
      else if (fire.fuel < 60) this.contextHint = 'The fire is hungry — bring wood';
      if (this.input.pressed('KeyE')) this.useFire(fire);
    }

    // Eat a berry.
    if (this.input.pressed('KeyQ')) this.eatBerry();

    // Build selection keys 1-5; Esc cancels. The signal pyre (5) only
    // unlocks at dawn of day 3 — pressing it earlier just says so.
    for (const [i, kind] of ['campfire', 'torch', 'wall', 'trap', 'signal'].entries()) {
      if (this.input.pressed(`Digit${i + 1}`)) {
        if (kind === 'signal' && !this.rescueUnlocked) {
          this.toast('The signal pyre unlocks on day 3 — survive two nights first', '#e5484d');
          continue;
        }
        this.buildSel = this.buildSel === kind ? null : kind;
        if (this.buildSel) this.toast(`${kind === 'campfire' ? 'Campfire' : kind === 'torch' ? 'Torch' : kind === 'wall' ? 'Wood wall' : kind === 'trap' ? 'Spike trap' : 'Signal pyre'} — click a spot to place it`, '#f2e8d5', 2);
      }
    }
    if (this.input.pressed('Escape')) this.buildSel = null;

    // Mouse click: place a building, or swing the axe.
    if (this.input.clicked()) {
      if (this.buildSel) this.placeBuild(mx, my);
      else this.swingAxe();
    }

    this.updateWolves(dt);
    updateParticles(this.world, dt);
    updateBushes(this.world, dt);
    this.updateCamera(dt);

    // Toasts age.
    for (const t of this.toasts) t.life -= dt;
    this.toasts = this.toasts.filter((t) => t.life > 0);

    if (this.input.pressed('KeyM')) {
      const muted = this.audio.toggleMute();
      this.toast(muted ? 'Sound off' : 'Sound on', '#f2e8d5', 1.5);
    }
  }

  walkable(x, y) {
    if (!onIsland(x, y)) return false;
    // Trees and rocks block; bushes and tufts do not.
    for (const t of this.world.trees) {
      if (dist(x, y, t.x, t.y) < t.size * 0.55) return false;
    }
    for (const r of this.world.rocks) {
      if (dist(x, y, r.x, r.y) < r.size * 0.7) return false;
    }
    for (const s of this.world.structures) {
      if (s.kind === 'wall' && dist(x, y, s.x, s.y) < 26) return false;
      if (s.kind === 'signal' && dist(x, y, s.x, s.y) < 26) return false;
    }
    return true;
  }

  advancePhase() {
    if (this.phase === 'day') {
      this.phase = 'night';
      this.phaseT = CFG.nightLength;
      this.nightSpawned = false;
      this.toast(`Night ${this.day} — the wolves are coming. Stay in the light.`, '#e5484d', 4);
      this.audio.howl();
    } else {
      this.day++;
      this.nightsSurvived++;
      if (this.day > CFG.nightsToWin) {
        // Dawn of day 4: the rescue helicopter only comes for a lit pyre.
        // Surviving without one still wins — the old way stays open.
        this.rescued = this.rescueCalled;
        this.win();
        return;
      }
      this.phase = 'day';
      this.phaseT = CFG.dayLength;
      this.toast(`Dawn of day ${this.day} — you lived through the night`, '#ffb347', 4);
      // Dawn of day 3 unlocks the signal pyre: a second way to win.
      if (this.day === 3 && !this.rescueUnlocked) {
        this.rescueUnlocked = true;
        this.toast('Day 3 — build a signal pyre (5) and light it: a helicopter comes at dawn', '#ffb347', 5);
      }
      this.audio.win();
    }
  }

  // --- storm weather --------------------------------------------------
  // Rain rolls in stormStartAfter seconds into the night and lasts
  // stormLength seconds. While it rains, campfires burn 2.5x faster
  // (feed the fire or lose the light) and lightning flashes light the
  // wolves up for a heartbeat — the one moment the dark gives them up.
  updateWeather(dt) {
    const w = this.weather;
    w.flash = Math.max(0, w.flash - dt * 3.5);
    if (this.phase !== 'night') {
      if (w.raining) {
        w.raining = false;
        w.bolt = null;
      }
      return;
    }
    const nightElapsed = CFG.nightLength - this.phaseT;
    const inStorm = nightElapsed >= CFG.stormStartAfter && nightElapsed < CFG.stormStartAfter + CFG.stormLength;
    if (inStorm && !w.raining) {
      w.raining = true;
      w.nextBolt = 0.4;
      this.toast('The storm is on — rain eats the fire. Feed it.', '#7fb8d8', 4);
      this.audio.thunder();
    }
    if (!inStorm && w.raining) {
      w.raining = false;
      w.bolt = null;
    }
    if (w.raining) {
      w.nextBolt -= dt;
      if (w.nextBolt <= 0) {
        w.nextBolt = CFG.lightningEveryMin + Math.random() * (CFG.lightningEveryMax - CFG.lightningEveryMin);
        w.flash = 1;
        w.bolts++;
        // A jagged bolt from the sky to a random point near the camera.
        const bx = this.camera.x + 120 + Math.random() * (this.canvas.width - 240);
        const pts = [{ x: bx, y: this.camera.y - 20 }];
        let x = bx;
        let y = this.camera.y - 20;
        while (y < this.camera.y + this.canvas.height * 0.75) {
          x += (Math.random() - 0.5) * 70;
          y += 34 + Math.random() * 40;
          pts.push({ x, y });
        }
        w.bolt = { pts, life: 0.28 };
        this.audio.thunder();
      }
    }
    if (w.bolt) {
      w.bolt.life -= dt;
      if (w.bolt.life <= 0) w.bolt = null;
    }
  }

  // --- actions ----------------------------------------------------------
  useFire(fire) {
    if (fire.fuel <= 0) {
      if (this.inv.wood >= 2) {
        this.inv.wood -= 2;
        fire.fuel = 40;
        this.audio.fire();
        addParticles(this.world, fire.x, fire.y - 6, 14, '#ffb347', 70, 0.8, 3);
        this.toast('The fire catches again', '#ffb347');
      } else {
        this.toast('Need 2 wood to relight the fire', '#e5484d');
      }
      return;
    }
    if (fire.fuel < 60 && this.inv.wood > 0) {
      this.inv.wood -= 1;
      fire.fuel = Math.min(CFG.fireMaxFuel, fire.fuel + CFG.fireFuelPerWood);
      this.audio.fire();
      addParticles(this.world, fire.x, fire.y - 6, 10, '#ffb347', 60, 0.8, 3);
      this.toast('Fed the fire', '#ffb347', 1.5);
      return;
    }
    if (this.inv.berry >= CFG.roastCostBerries) {
      this.inv.berry -= CFG.roastCostBerries;
      this.player.hunger = Math.min(100, this.player.hunger + CFG.roastHunger);
      this.player.hp = Math.min(100, this.player.hp + CFG.roastHeal);
      this.stats.eaten++;
      this.audio.eat();
      addFloater(this.world, this.player.x, this.player.y - 24, '+30 food', '#ffb347');
      this.toast('Roasted berries — warm and filling', '#ffb347', 2);
    }
  }

  eatBerry() {
    if (this.inv.berry <= 0) {
      this.toast('No berries — pick them from bushes', '#e5484d', 1.5);
      return;
    }
    if (this.player.hunger >= 100) {
      this.toast('Already full', '#f2e8d5', 1.5);
      return;
    }
    this.inv.berry -= 1;
    this.player.hunger = Math.min(100, this.player.hunger + CFG.berryHunger);
    this.stats.eaten++;
    this.audio.eat();
    addFloater(this.world, this.player.x, this.player.y - 24, `+${CFG.berryHunger} food`, '#ffb347');
  }

  placeBuild(x, y) {
    const kind = this.buildSel;
    if (!kind) return;
    if (kind === 'signal' && !this.rescueUnlocked) {
      this.toast('The signal pyre unlocks on day 3', '#e5484d');
      return;
    }
    if (!this.canAfford(kind)) {
      const c = CFG.costs[kind];
      this.toast(`Not enough: ${Object.entries(c).map(([k, v]) => `${v} ${k}`).join(' · ')}`, '#e5484d');
      return;
    }
    if (!canBuildAt(this.world, x, y, kind)) {
      this.toast('Cannot build here — too close to something, or off the island', '#e5484d');
      return;
    }
    for (const [k, v] of Object.entries(CFG.costs[kind])) this.inv[k] -= v;
    const s = { kind, x, y };
    if (kind === 'campfire') s.fuel = 60;
    if (kind === 'wall') s.hp = CFG.wallHp;
    if (kind === 'signal') s.lit = false;
    this.world.structures.push(s);
    this.stats.built++;
    this.audio.build();
    addParticles(this.world, x, y, 12, '#d9c08a', 60, 0.6, 3);
    this.toast(`${kind === 'campfire' ? 'Campfire built — it burns wood, keep it fed' : kind === 'torch' ? 'Torch planted' : kind === 'wall' ? 'Wall raised' : kind === 'trap' ? 'Spike trap set' : 'Signal pyre built — stand by it and press E to light it (2 wood)'}`, '#ffb347');
    this.buildSel = null;
  }

  // Light the signal pyre: 2 wood, and the rescue is called. A lit pyre
  // burns bright enough to count as light, so it also holds the dark off.
  lightSignal(signal) {
    if (this.inv.wood < CFG.signalLightWood) {
      this.toast('Need 2 wood to light the signal pyre', '#e5484d');
      return;
    }
    this.inv.wood -= CFG.signalLightWood;
    signal.lit = true;
    this.rescueCalled = true;
    this.audio.fire();
    addParticles(this.world, signal.x, signal.y - 20, 20, '#ffb347', 90, 1.0, 3.5);
    this.toast('RESCUE CALLED — the helicopter comes at dawn. Hold the light.', '#ffb347', 4);
  }

  swingAxe() {
    const p = this.player;
    if (p.swingT > 0) return;
    p.swingT = CFG.axeCooldown;
    this.audio.swing();
    const cx = p.x + Math.cos(p.aim) * 70;
    const cy = p.y + Math.sin(p.aim) * 70;
    // Wolves first — combat beats gathering.
    for (const w of this.world.wolves) {
      if (dist(cx, cy, w.x, w.y) < 78) {
        this.hitWolf(w, CFG.axeDamage);
        return;
      }
    }
    // Then the nearest harvestable in range.
    const target = this.nearestHarvest(cx, cy);
    if (target) this.harvest(target);
  }

  nearestHarvest(x, y) {
    // Returns the live entity (not a copy) plus its kind, so harvest()
    // mutates the real tree / rock / bush / tuft.
    let best = null;
    let bestKind = null;
    let bestD = CFG.interactRange;
    const consider = (e, kind) => {
      const d = dist(x, y, e.x, e.y);
      if (d < bestD) {
        best = e;
        bestKind = kind;
        bestD = d;
      }
    };
    for (const t of this.world.trees) consider(t, 'tree');
    for (const r of this.world.rocks) consider(r, 'rock');
    for (const b of this.world.bushes) if (b.berries > 0) consider(b, 'bush');
    for (const t of this.world.tufts) consider(t, 'tuft');
    return best ? { e: best, kind: bestKind } : null;
  }

  harvest(target) {
    const w = this.world;
    const t = target.e;
    if (target.kind === 'tree') {
      t.hp -= 1;
      this.audio.chop();
      addParticles(w, t.x, t.y - 10, 8, '#a9804f', 70, 0.6, 3);
      if (t.hp <= 0) {
        w.trees = w.trees.filter((x) => x !== t);
        w.stumps.push({ x: t.x, y: t.y });
        this.inv.wood += 3;
        this.stats.wood += 3;
        addFloater(w, t.x, t.y - 30, '+3 wood', '#f2e8d5');
      } else {
        this.inv.wood += 1;
        this.stats.wood += 1;
        addFloater(w, t.x, t.y - 30, '+1 wood', '#f2e8d5');
      }
    } else if (target.kind === 'rock') {
      t.hp -= 1;
      this.audio.chop();
      addParticles(w, t.x, t.y, 8, '#9aa0a3', 70, 0.6, 3);
      if (t.hp <= 0) {
        w.rocks = w.rocks.filter((x) => x !== t);
        this.inv.stone += 3;
        this.stats.stone += 3;
        addFloater(w, t.x, t.y - 24, '+3 stone', '#f2e8d5');
      } else {
        this.inv.stone += 1;
        this.stats.stone += 1;
        addFloater(w, t.x, t.y - 24, '+1 stone', '#f2e8d5');
      }
    } else if (target.kind === 'bush') {
      t.berries -= 1;
      this.inv.berry += 1;
      this.stats.berry += 1;
      this.audio.pickup();
      addFloater(w, t.x, t.y - 24, '+1 berry', '#d94f4f');
    } else if (target.kind === 'tuft') {
      w.tufts = w.tufts.filter((x) => x !== t);
      this.inv.fiber += 1;
      this.stats.fiber += 1;
      this.audio.pickup();
      addFloater(w, t.x, t.y - 18, '+1 fiber', '#c9b458');
    }
  }

  hitWolf(w, dmg) {
    w.hp -= dmg;
    w.flash = 0.15;
    const p = this.player;
    const a = Math.atan2(w.y - p.y, w.x - p.x);
    w.x += Math.cos(a) * 14;
    w.y += Math.sin(a) * 14;
    addParticles(this.world, w.x, w.y, 8, '#e5484d', 80, 0.5, 3);
    this.audio.chop();
    if (w.hp <= 0) {
      this.world.wolves = this.world.wolves.filter((x) => x !== w);
      this.wolvesSlain++;
      this.audio.wolfDie();
      addParticles(this.world, w.x, w.y, 18, '#3a3f45', 90, 0.8, 4);
      addFloater(this.world, w.x, w.y - 20, 'Wolf down', '#ffb347');
    }
  }

  // --- wolves -----------------------------------------------------------
  updateWolves(dt) {
    const w = this.world;
    const p = this.player;
    if (this.phase === 'night' && !this.nightSpawned) {
      this.nightSpawned = true;
      const n = CFG.wolfCount(this.day);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + this.day;
        const d = 620 + (i % 2) * 120;
        const x = clamp(p.x + Math.cos(a) * d, 120, CFG.worldW - 120);
        const y = clamp(p.y + Math.sin(a) * d, 120, CFG.worldH - 120);
        w.wolves.push({ x, y, hp: CFG.wolfHp, maxHp: CFG.wolfHp, face: a + Math.PI, biteT: 0, state: 'approach', circleDir: i % 2 === 0 ? 1 : -1 });
      }
      this.toast(`${n} wolves slip out of the dark`, '#e5484d');
    }
    for (const wolf of [...w.wolves]) {
      wolf.biteT = Math.max(0, wolf.biteT - dt);
      wolf.flash = Math.max(0, (wolf.flash ?? 0) - dt);
      const dp = dist(wolf.x, wolf.y, p.x, p.y);
      const inLight = lightAt(w, wolf.x, wolf.y);
      // Wolves fear the light: they circle its edge unless the fire is
      // nearly out or the player is out in the dark with them.
      const fire = fireAt(w, p.x, p.y);
      const fireWeak = !fire || fire.fuel < 25;
      const playerExposed = !lightAt(w, p.x, p.y);
      if (dp < 46) wolf.state = 'attack';
      else if (inLight && !fireWeak && !playerExposed) wolf.state = 'circle';
      else wolf.state = 'approach';
      let tx;
      let ty;
      let speed = CFG.wolfSpeed;
      if (wolf.state === 'attack') {
        tx = p.x;
        ty = p.y;
        speed = CFG.wolfSpeed * 1.25;
      } else if (wolf.state === 'circle') {
        const a = Math.atan2(wolf.y - p.y, wolf.x - p.x) + wolf.circleDir * dt * 0.9;
        const r = 150;
        tx = p.x + Math.cos(a) * r;
        ty = p.y + Math.sin(a) * r;
      } else {
        tx = p.x;
        ty = p.y;
      }
      const a = Math.atan2(ty - wolf.y, tx - wolf.x);
      wolf.face = a;
      const step = speed * dt;
      const nx = wolf.x + Math.cos(a) * step;
      const ny = wolf.y + Math.sin(a) * step;
      // Walls block wolves; traps hurt them.
      let blocked = false;
      for (const s of w.structures) {
        if (s.kind === 'wall' && dist(nx, ny, s.x, s.y) < 26) {
          blocked = true;
          s.hp -= 30 * dt;
          if (s.hp <= 0) {
            w.structures = w.structures.filter((x) => x !== s);
            addParticles(w, s.x, s.y, 12, '#a9804f', 80, 0.7, 3);
            this.toast('A wall was smashed through', '#e5484d');
          }
          break;
        }
        if (s.kind === 'trap' && dist(nx, ny, s.x, s.y) < 22) {
          wolf.hp -= CFG.trapDamage;
          addParticles(w, wolf.x, wolf.y, 10, '#e5484d', 90, 0.5, 3);
          w.structures = w.structures.filter((x) => x !== s);
          this.toast('A trap snaps shut', '#ffb347', 1.5);
          if (wolf.hp <= 0) {
            w.wolves = w.wolves.filter((x) => x !== wolf);
            this.wolvesSlain++;
            this.audio.wolfDie();
            continue;
          }
        }
      }
      if (!blocked) {
        wolf.x = clamp(nx, 60, CFG.worldW - 60);
        wolf.y = clamp(ny, 60, CFG.worldH - 60);
      }
      // Bite when close.
      if (dp < 44 && wolf.biteT <= 0) {
        wolf.biteT = CFG.wolfBiteCooldown;
        p.hp -= CFG.wolfBite;
        p.hurtT = 0.4;
        this.audio.hurt();
        addParticles(w, p.x, p.y, 8, '#e5484d', 70, 0.5, 3);
        if (p.hp <= 0) {
          this.die('Torn down by wolves in the dark — keep the fire fed, and the axe ready.');
          return;
        }
      }
    }
    // Dawn clears the night's wolves.
    if (this.phase === 'day' && w.wolves.length > 0 && this.dayFrac > 0.02) {
      w.wolves = [];
    }
  }

  updateCamera(dt) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const tx = clamp(this.player.x - W / 2, 0, CFG.worldW - W);
    const ty = clamp(this.player.y - H / 2, 0, CFG.worldH - H);
    this.camera.x += (tx - this.camera.x) * Math.min(1, dt * 6);
    this.camera.y += (ty - this.camera.y) * Math.min(1, dt * 6);
  }

  // Centre the camera on the player at once (no easing). Used for the
  // frozen screenshot scenes, where the loop never runs updateCamera.
  snapCamera() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    this.camera.x = clamp(this.player.x - W / 2, 0, CFG.worldW - W);
    this.camera.y = clamp(this.player.y - H / 2, 0, CFG.worldH - H);
  }
}

// --- boot ---------------------------------------------------------------
export function boot() {
  const canvas = document.getElementById('game');
  const resize = () => {
    game.renderer.resize(window.innerWidth, window.innerHeight);
  };
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed')) || 1;
  const game = new Game(canvas, seed);
  window.addEventListener('resize', resize);
  resize();
  if (game.shotMode) {
    // Frozen scene: centre the camera on the real viewport and paint one
    // frame synchronously, so the picture exists even if the screenshot
    // fires before the first animation frame.
    game.snapCamera();
    game.renderer.render(game, 0);
    document.title = 'shot-ready';
  }
  const status = document.getElementById('status');
  let last = performance.now();
  let shotTaken = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (game.shotMode) {
      // Frozen scene for screenshots: render once, never advance time.
      if (!shotTaken) {
        game.renderer.render(game, 0);
        shotTaken = true;
        document.title = 'shot-ready';
      }
      return;
    }
    // Global keys, handled here so they work on every screen.
    if (game.input.pressed('Enter') || (game.input.clicked() && game.state === 'title')) {
      if (game.state === 'title') game.start();
    }
    if (game.input.pressed('KeyR') && (game.state === 'over' || game.state === 'won')) {
      game.reset(game.seed);
      game.state = 'playing';
    }
    if (game.input.pressed('KeyP')) {
      if (game.state === 'playing' || game.state === 'paused') game.togglePause();
    }
    if (game.input.pressed('Escape')) {
      if (game.buildSel) game.buildSel = null;
      else if (game.state === 'playing' || game.state === 'paused') game.togglePause();
    }
    game.update(dt);
    game.renderer.render(game, dt);
    game.input.endFrame();
    if (status) {
      status.textContent =
        game.state === 'playing'
          ? `Day ${game.day}, ${game.phase}. Health ${Math.ceil(game.player.hp)}, hunger ${Math.ceil(game.player.hunger)}, warmth ${Math.ceil(game.player.warmth)}.`
          : '';
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return game;
}
