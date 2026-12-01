// Deterministic staged scenes for the four screenshots. A shot freezes
// time: the renderer draws one frame and the loop never advances the
// clock, so the same URL always produces the same picture.
//   ?shot=start&seed=1  title screen over the island at first light
//   ?shot=storm&seed=1  night 2, storm peak: rain, lightning, wolves at the fire
//   ?shot=rescue&seed=1 day 3 dusk, signal pyre lit: smoke, helicopter, wolves
//   ?shot=day&seed=1    day 1, campfire built, chopping a tree
//   ?shot=night&seed=1  night 1, fire pool, wolves at the dark edge
//   ?shot=end&seed=1    victory dawn of day 4, rescued by helicopter
import { CFG } from './config.js';
import { dist } from './random.js';
import { canBuildAt } from './world.js';

function placeCampfire(game, x, y) {
  game.world.structures.push({ kind: 'campfire', x, y, fuel: 78 });
}

function placeTorch(game, x, y) {
  game.world.structures.push({ kind: 'torch', x, y });
}

function placeWall(game, x, y) {
  game.world.structures.push({ kind: 'wall', x, y, hp: CFG.wallHp });
}

function placeTrap(game, x, y) {
  game.world.structures.push({ kind: 'trap', x, y });
}

function putPlayer(game, x, y, aim) {
  game.player.x = x;
  game.player.y = y;
  game.player.aim = aim;
  game.camera.x = Math.max(0, Math.min(CFG.worldW - game.canvas.width, x - game.canvas.width / 2));
  game.camera.y = Math.max(0, Math.min(CFG.worldH - game.canvas.height, y - game.canvas.height / 2));
}

function spawnWolvesAtEdge(game, fireX, fireY, fireR, n) {
  for (let i = 0; i < n; i++) {
    const a = -0.4 + i * 0.45;
    const r = fireR + 20 + (i % 2) * 30;
    game.world.wolves.push({
      x: fireX + Math.cos(a) * r,
      y: fireY + Math.sin(a) * r,
      hp: CFG.wolfHp,
      maxHp: CFG.wolfHp,
      face: a + Math.PI,
      biteT: 0,
      state: 'circle',
      circleDir: i % 2 === 0 ? 1 : -1,
    });
  }
}

export function applyShot(game, shot, seed) {
  game.reset(seed);
  const W = game.canvas.width || 1280;
  const H = game.canvas.height || 480;
  game.state = 'playing';
  game.inv = { wood: 9, stone: 6, berry: 5, fiber: 3 };
  game.stats = { wood: 12, stone: 6, berry: 5, fiber: 3, eaten: 1, built: 1 };

  if (shot === 'start') {
    game.state = 'title';
    game.phase = 'day';
    game.dayFrac = 0.06;
    game.duskFactor = 0;
    putPlayer(game, CFG.islandCX, CFG.islandCY + 40, -Math.PI / 2);
    placeCampfire(game, CFG.islandCX + 130, CFG.islandCY - 30);
    return;
  }

  if (shot === 'storm') {
    // The cover: night 2, storm at its peak — rain falling, one bolt in
    // the sky, the flash frozen mid-strike so the wolves ringing the
    // firelight stand out of the dark. Player mid-swing at a lunging wolf.
    game.phase = 'night';
    game.day = 2;
    game.dayFrac = 0.72;
    game.phaseT = 30;
    game.duskFactor = 1;
    game.nightsSurvived = 1;
    game.wolvesSlain = 4;
    game.player.hp = 68;
    game.player.hunger = 55;
    game.player.warmth = 64;
    game.inv = { wood: 12, stone: 6, berry: 5, fiber: 3 };
    game.stats = { wood: 26, stone: 12, berry: 8, fiber: 5, eaten: 3, built: 4 };
    game.toasts = [{ text: 'The storm is on — rain eats the fire. Feed it.', color: '#7fb8d8', life: 3 }];
    const fx = CFG.islandCX;
    const fy = CFG.islandCY + 40;
    placeCampfire(game, fx, fy);
    // Fuel low enough that the fire pool is tight and the threat reads.
    game.world.structures[0].fuel = 42;
    placeTorch(game, fx - 150, fy + 90);
    placeTorch(game, fx + 150, fy + 90);
    placeWall(game, fx - 120, fy - 110);
    placeWall(game, fx + 170, fy - 110);
    placeTrap(game, fx + 190, fy - 60);
    const fireR = CFG.fireLightBase + 42 * CFG.fireLightPerFuel;
    spawnWolvesAtEdge(game, fx, fy, fireR, 5);
    // One wolf lunging in close, lit by the flash.
    game.world.wolves.push({
      x: fx - 150,
      y: fy - 90,
      hp: 50,
      maxHp: CFG.wolfHp,
      face: Math.atan2(fy - (fy - 90), fx - (fx - 150)),
      biteT: 0,
      state: 'approach',
      circleDir: 1,
    });
    putPlayer(game, fx + 40, fy + 50, -Math.PI * 0.75);
    game.player.swingT = 0.15;
    // Freeze the storm mid-flash: rain falling, one bolt in the sky.
    // Player-relative coordinates, so the bolt lands in the same place
    // no matter what size the canvas had when the shot was staged:
    // just right of the fire, clear of the HUD, striking the ground.
    game.weather.raining = true;
    game.weather.flash = 0.65;
    const bx = fx + 150;
    const boltPts = [{ x: bx, y: game.player.y - 260 }];
    let px = bx;
    let py = game.player.y - 260;
    while (py < game.player.y + 60) {
      px += (Math.sin(boltPts.length * 12.7) - 0.5) * 60;
      py += 36;
      boltPts.push({ x: px, y: py });
    }
    game.weather.bolt = { pts: boltPts, life: 0.28 };
    return;
  }

  if (shot === 'rescue') {
    // The new cover: day 3 at dusk — the signal pyre is lit, its smoke
    // column climbs, the rescue helicopter comes in from the horizon
    // with its searchlight on the fire, and wolves ring the light.
    // The HUD says RESCUE CALLED, so the whole arc reads in one frame.
    game.phase = 'day';
    game.day = 3;
    game.dayFrac = 0.95;
    game.phaseT = 8;
    game.duskFactor = 0.85;
    game.nightsSurvived = 2;
    game.wolvesSlain = 7;
    game.rescueUnlocked = true;
    game.rescueCalled = true;
    game.player.hp = 74;
    game.player.hunger = 61;
    game.player.warmth = 82;
    game.inv = { wood: 10, stone: 4, berry: 3, fiber: 2 };
    game.stats = { wood: 38, stone: 14, berry: 10, fiber: 6, eaten: 5, built: 6 };
    game.toasts = [{ text: 'RESCUE CALLED — the helicopter is coming at dawn. Hold the light.', color: '#ffb347', life: 3 }];
    const fx = CFG.islandCX;
    const fy = CFG.islandCY + 40;
    game.world.structures.push({ kind: 'signal', x: fx, y: fy, lit: true });
    placeCampfire(game, fx - 150, fy + 70);
    game.world.structures[game.world.structures.length - 1].fuel = 55;
    placeTorch(game, fx - 190, fy + 120);
    placeTorch(game, fx + 170, fy + 110);
    placeWall(game, fx - 130, fy - 120);
    placeWall(game, fx + 180, fy - 120);
    placeTrap(game, fx + 200, fy - 50);
    const fireR = CFG.signalLight;
    spawnWolvesAtEdge(game, fx, fy, fireR, 5);
    // One wolf lunging in close, lit by the searchlight.
    game.world.wolves.push({
      x: fx - 140,
      y: fy - 100,
      hp: 50,
      maxHp: CFG.wolfHp,
      face: Math.atan2(fy - (fy - 100), fx - (fx - 140)),
      biteT: 0,
      state: 'approach',
      circleDir: 1,
    });
    putPlayer(game, fx + 40, fy + 50, -Math.PI * 0.75);
    game.player.swingT = 0.15;
    // Helicopter on the horizon, searchlight on the signal fire.
    // Camera is centred on the player, so these world coords land the
    // heli at about (960, 62) on a 1280x480 frame — clear of the day
    // dial, the toast line and the score panel.
    game.heli = { x: fx + 360, y: fy - 128, tx: fx, ty: fy };
    return;
  }

  if (shot === 'day') {
    game.phase = 'day';
    game.day = 1;
    game.dayFrac = 0.35;
    game.phaseT = 58;
    game.duskFactor = 0;
    game.toasts = [];
    // Camp at the island centre; player chopping the nearest tree.
    // Buildings sit at fixed offsets from the player, so the campfire,
    // torch, wall and trap are all in frame below the HUD.
    const tree = game.world.trees.reduce((best, t) => {
      const d = dist(t.x, t.y, CFG.islandCX + 90, CFG.islandCY + 60);
      return !best || d < best.d ? { t, d } : best;
    }, null).t;
    tree.hp = 2;
    putPlayer(game, tree.x - 60, tree.y + 30, Math.atan2(tree.y - (tree.y + 30), tree.x - (tree.x - 60)));
    game.player.swingT = 0.2;
    const px = game.player.x;
    const py = game.player.y;
    placeCampfire(game, px + 30, py - 130);
    placeTorch(game, px - 170, py + 40);
    placeWall(game, px + 170, py + 110);
    placeTrap(game, px + 190, py - 60);
    return;
  }

  if (shot === 'night') {
    game.phase = 'night';
    game.day = 1;
    game.dayFrac = 0.72;
    game.phaseT = 34;
    game.duskFactor = 1;
    game.nightsSurvived = 0;
    game.player.hp = 82;
    game.player.hunger = 64;
    game.player.warmth = 71;
    game.toasts = [{ text: 'Night 1 — the wolves are coming. Stay in the light.', color: '#e5484d', life: 3 }];
    const fx = CFG.islandCX;
    const fy = CFG.islandCY + 40;
    placeCampfire(game, fx, fy);
    placeTorch(game, fx - 150, fy + 90);
    placeTorch(game, fx + 150, fy + 90);
    placeWall(game, fx - 120, fy - 110);
    placeTrap(game, fx + 190, fy - 60);
    const fireR = CFG.fireLightBase + 78 * CFG.fireLightPerFuel;
    spawnWolvesAtEdge(game, fx, fy, fireR, 4);
    // One wolf already inside the dark, closer to the camera.
    game.world.wolves.push({
      x: fx - 260,
      y: fy - 140,
      hp: 40,
      maxHp: CFG.wolfHp,
      face: Math.atan2(fy - (fy - 140), fx - (fx - 260)),
      biteT: 0,
      state: 'approach',
      circleDir: 1,
    });
    putPlayer(game, fx + 40, fy + 50, -Math.PI * 0.75);
    game.player.swingT = 0.15;
    return;
  }

  if (shot === 'end') {
    game.state = 'won';
    game.day = 4;
    game.phase = 'day';
    game.dayFrac = 0.02;
    game.phaseT = CFG.dayLength;
    game.duskFactor = 0;
    game.nightsSurvived = 3;
    game.wolvesSlain = 9;
    // The rescue ending: the pyre was lit, the helicopter came at dawn.
    game.rescueUnlocked = true;
    game.rescueCalled = true;
    game.rescued = true;
    game.stats = { wood: 41, stone: 18, berry: 11, fiber: 6, eaten: 7, built: 6 };
    game.player.hp = 76;
    game.player.hunger = 58;
    game.player.warmth = 100;
    const fx = CFG.islandCX;
    const fy = CFG.islandCY + 40;
    placeCampfire(game, fx - 260, fy + 40);
    // The lit signal pyre behind the win screen, smoke still rising.
    game.world.structures.push({ kind: 'signal', x: fx - 330, y: fy - 30, lit: true });
    placeTorch(game, fx - 150, fy + 90);
    placeTorch(game, fx + 150, fy + 90);
    placeWall(game, fx - 120, fy - 110);
    placeWall(game, fx + 170, fy - 110);
    placeTrap(game, fx + 190, fy - 60);
    putPlayer(game, fx + 40, fy + 50, -Math.PI / 2);
    return;
  }

  // Unknown shot name: fall back to the day scene.
  applyShot(game, 'day', seed);
}
