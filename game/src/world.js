// EMBERFALL — the island itself: one seeded scatter of trees, rocks, berry
// bushes and grass, a pond, and the structures the player builds on it.
// Everything the renderer draws and the player bumps into lives here.
import { NODE, WORLD } from './config.js';

let nodeId = 1;

/** Make one resource node of `kind` at (x, y). */
function makeNode(kind, x, y, rng) {
  const spec = NODE[kind];
  return {
    id: nodeId,
    kind,
    x,
    y,
    hits: spec.hits,
    maxHits: spec.hits,
    yield: spec.yield,
    /** Visual variety: 0..1, picked once so the same node always looks same. */
    tint: rng.next(),
    size: rng.range(0.85, 1.25),
    sway: rng.range(0, Math.PI * 2),
  };
}

/** Grow the island from `rng`. The pond sits south-west; the clearing in
 *  the middle is where a camp belongs. */
export function createWorld(rng) {
  const world = {
    nodes: [],
    walls: [],
    fires: [],
    shelters: [],
    pond: { x: WORLD.width * 0.24, y: WORLD.height * 0.72, rx: 250, ry: 150 },
    flowers: [],
    pebbles: [],
    ash: [],
  };
  const margin = 90;
  const clearR = 260;
  const cx = WORLD.width / 2;
  const cy = WORLD.height / 2;
  function farFromClear(x, y) {
    return Math.hypot(x - cx, y - cy) > clearR;
  }
  function inPond(x, y) {
    const dx = (x - world.pond.x) / world.pond.rx;
    const dy = (y - world.pond.y) / world.pond.ry;
    return dx * dx + dy * dy < 1.15;
  }
  function scatter(kind, count) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 12) {
      guard += 1;
      const x = rng.range(margin, WORLD.width - margin);
      const y = rng.range(margin, WORLD.height - margin);
      if (!farFromClear(x, y) || inPond(x, y)) continue;
      if (world.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 64)) continue;
      world.nodes.push(makeNode(kind, x, y, rng));
      placed += 1;
    }
  }
  scatter('tree', 74);
  scatter('rock', 42);
  scatter('bush', 30);
  scatter('grass', 130);
  for (let i = 0; i < 90; i += 1) {
    world.flowers.push({
      x: rng.range(40, WORLD.width - 40),
      y: rng.range(40, WORLD.height - 40),
      color: rng.pick(['#e8a0b4', '#f2d06b', '#c9a7e8', '#f6f6f6']),
      size: rng.range(2, 4),
    });
  }
  for (let i = 0; i < 70; i += 1) {
    world.pebbles.push({
      x: rng.range(40, WORLD.width - 40),
      y: rng.range(40, WORLD.height - 40),
      size: rng.range(2, 5),
    });
  }
  return world;
}

/** The nearest living node of any kind within `range` of (x, y), or null. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range;
  for (const node of world.nodes) {
    if (node.hits <= 0) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** True when the circle at (x, y, r) overlaps a solid thing: a tree, a
 *  rock, a wall, the pond's edge or the world's border. */
export function blockedAt(world, x, y, r) {
  if (x < 24 + r || y < 24 + r || x > WORLD.width - 24 - r || y > WORLD.height - 24 - r) return true;
  const dx = (x - world.pond.x) / (world.pond.rx + r);
  const dy = (y - world.pond.y) / (world.pond.ry + r);
  if (dx * dx + dy * dy < 1) return true;
  for (const node of world.nodes) {
    if (node.hits <= 0 || (node.kind !== 'tree' && node.kind !== 'rock')) continue;
    const solid = node.kind === 'tree' ? 13 : 20;
    if (Math.hypot(node.x - x, node.y - y) < solid + r * 0.7) return true;
  }
  for (const wall of world.walls) {
    if (Math.abs(x - wall.x) < 34 + r && Math.abs(y - wall.y) < 12 + r) return true;
  }
  return false;
}

/** Step a circle at (x, y, r) by (dx, dy), sliding along what blocks it:
 *  try the full step, then each axis alone. */
export function moveCircle(world, x, y, r, dx, dy) {
  if (!blockedAt(world, x + dx, y + dy, r)) return [x + dx, y + dy];
  if (!blockedAt(world, x + dx, y, r)) return [x + dx, y];
  if (!blockedAt(world, x, y + dy, r)) return [x, y + dy];
  return [x, y];
}

/** A lit campfire within `range` of (x, y), or null. */
export function nearFire(world, x, y, range) {
  for (const fire of world.fires) {
    if (fire.lit && Math.hypot(fire.x - x, fire.y - y) < range) return fire;
  }
  return null;
}

/** A shelter within `range` of (x, y), or null. */
export function nearShelter(world, x, y, range) {
  for (const s of world.shelters) {
    if (Math.hypot(s.x - x, s.y - y) < range) return s;
  }
  return null;
}
