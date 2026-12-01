// World generation + entity state. The island is seeded: same seed, same
// trees, rocks and bushes, so a screenshot can be restaged exactly.
import { CFG } from './config.js';
import { clamp, dist, mulberry32, makeNoise } from './random.js';

export function onIsland(x, y) {
  const dx = (x - CFG.islandCX) / CFG.islandRX;
  const dy = (y - CFG.islandCY) / CFG.islandRY;
  return dx * dx + dy * dy <= 1;
}

export function inPond(x, y) {
  const dx = (x - CFG.pond.x) / CFG.pond.rx;
  const dy = (y - CFG.pond.y) / CFG.pond.ry;
  return dx * dx + dy * dy <= 1;
}

function scatter(rand, count, minDist, ok) {
  const pts = [];
  let guard = 0;
  while (pts.length < count && guard < count * 60) {
    guard++;
    const x = 140 + rand() * (CFG.worldW - 280);
    const y = 140 + rand() * (CFG.worldH - 280);
    if (!ok(x, y)) continue;
    let far = true;
    for (const p of pts) {
      if (dist(x, y, p.x, p.y) < minDist) {
        far = false;
        break;
      }
    }
    if (far) pts.push({ x, y });
  }
  return pts;
}

export function genWorld(seed) {
  const rand = mulberry32(seed);
  const noise = makeNoise(seed);
  const clearOfSpawn = (x, y) => onIsland(x, y) && !inPond(x, y) && dist(x, y, CFG.islandCX, CFG.islandCY) > 170;

  const trees = scatter(rand, CFG.treeCount, 95, clearOfSpawn).map((p) => ({
    ...p,
    kind: 'tree',
    hp: 3,
    maxHp: 3,
    size: 26 + rand() * 14,
    lean: (rand() - 0.5) * 0.16,
    shape: rand() < 0.55 ? 'pine' : rand() < 0.75 ? 'oak' : 'snag',
    tint: rand(),
  }));
  const rocks = scatter(rand, CFG.rockCount, 110, clearOfSpawn).map((p) => ({
    ...p,
    kind: 'rock',
    hp: 3,
    maxHp: 3,
    size: 20 + rand() * 12,
  }));
  const bushes = scatter(rand, CFG.bushCount, 120, clearOfSpawn).map((p) => ({
    ...p,
    kind: 'bush',
    berries: 3,
    size: 20 + rand() * 8,
  }));
  const tufts = scatter(rand, CFG.tuftCount, 34, (x, y) => onIsland(x, y) && !inPond(x, y)).map((p) => ({
    ...p,
    kind: 'tuft',
    fiber: 1,
    size: 8 + rand() * 7,
  }));
  const flowers = scatter(rand, CFG.flowerCount, 40, (x, y) => onIsland(x, y) && !inPond(x, y)).map((p) => ({
    ...p,
    kind: 'flower',
    hue: rand(),
  }));
  const pebbles = scatter(rand, 48, 26, (x, y) => onIsland(x, y) && !inPond(x, y)).map((p) => ({
    ...p,
    kind: 'pebble',
    size: 2 + rand() * 3.5,
  }));

  return {
    seed,
    noise,
    trees,
    rocks,
    bushes,
    tufts,
    flowers,
    pebbles,
    wolves: [],
    structures: [], // {kind: campfire|torch|wall|trap, x, y, ...}
    particles: [],
    floaters: [], // {x, y, text, color, life}
    stumps: [], // felled trees leave a stump
  };
}

// --- structures -------------------------------------------------------

export function fireAt(world, x, y) {
  // Nearest lit campfire within its light radius, or null.
  let best = null;
  let bestD = Infinity;
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || s.fuel <= 0) continue;
    const r = CFG.fireLightBase + s.fuel * CFG.fireLightPerFuel;
    const d = dist(x, y, s.x, s.y);
    if (d < r && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

export function lightAt(world, x, y) {
  // True when the point is inside any light source (fire or torch).
  if (fireAt(world, x, y)) return true;
  for (const s of world.structures) {
    if (s.kind === 'torch' && dist(x, y, s.x, s.y) < CFG.torchLight) return true;
    // A lit signal pyre burns bright enough to count as light.
    if (s.kind === 'signal' && s.lit && dist(x, y, s.x, s.y) < CFG.signalLight) return true;
  }
  return false;
}

export function nearestFire(world, x, y, maxD = 130) {
  let best = null;
  let bestD = maxD;
  for (const s of world.structures) {
    if (s.kind !== 'campfire') continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

export function canBuildAt(world, x, y, kind) {
  if (!onIsland(x, y) || inPond(x, y)) return false;
  if (dist(x, y, CFG.islandCX, CFG.islandCY) < 60) return false;
  for (const t of world.trees) if (dist(x, y, t.x, t.y) < t.size + 26) return false;
  for (const r of world.rocks) if (dist(x, y, r.x, r.y) < r.size + 26) return false;
  for (const s of world.structures) {
    const min = kind === 'wall' ? 46 : 70;
    if (dist(x, y, s.x, s.y) < min) return false;
  }
  return true;
}

export function addParticles(world, x, y, n, color, speed = 60, life = 0.7, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 20,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      size: size * (0.7 + Math.random() * 0.6),
      color,
    });
  }
}

export function addFloater(world, x, y, text, color = '#f2e8d5') {
  world.floaters.push({ x, y, text, color, life: 1.1 });
}

export function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 30 * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const f of world.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  world.floaters = world.floaters.filter((f) => f.life > 0);
}

export function updateBushes(world, dt) {
  // Berries regrow slowly, one bush at a time, so the island keeps feeding.
  for (const b of world.bushes) {
    if (b.berries < 3) {
      b.regrow = (b.regrow ?? 0) + dt;
      if (b.regrow > 45) {
        b.berries++;
        b.regrow = 0;
      }
    }
  }
}

export function clampToWorld(x, y, r) {
  return {
    x: clamp(x, r, CFG.worldW - r),
    y: clamp(y, r, CFG.worldH - r),
  };
}
