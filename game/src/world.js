// World generation for Emberfall Hollow: one forest clearing with a pond,
// scattered gatherable nodes and decorative flowers. Everything is placed
// from the world's seed, so the hollow is identical on every load.
import { mulberry32, range, rangeInt, clamp } from './rng.js';

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1900;

// How many hits a node takes and what each hit yields.
export const NODE_DEFS = {
  tree: { name: 'Pine', hits: 3, yield: { wood: 2 }, radius: 26 },
  rock: { name: 'Stone', hits: 3, yield: { stone: 2 }, radius: 24 },
  bush: { name: 'Berry Bush', hits: 2, yield: { berry: 2 }, radius: 22 },
  mushroom: { name: 'Mushroom', hits: 1, yield: { mushroom: 1 }, radius: 14 },
  flint: { name: 'Flint', hits: 1, yield: { flint: 1 }, radius: 16 },
};

function scatter(rng, count, margin, avoid) {
  const points = [];
  let guard = 0;
  while (points.length < count && guard < count * 40) {
    guard++;
    const x = range(rng, margin, WORLD_WIDTH - margin);
    const y = range(rng, margin, WORLD_HEIGHT - margin);
    let ok = true;
    for (const a of avoid) {
      const dx = x - a.x;
      const dy = y - a.y;
      if (dx * dx + dy * dy < (a.r + 46) * (a.r + 46)) { ok = false; break; }
    }
    if (!ok) continue;
    for (const p of points) {
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy < 70 * 70) { ok = false; break; }
    }
    if (ok) points.push({ x, y });
  }
  return points;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const pond = { x: WORLD_WIDTH * 0.72, y: WORLD_HEIGHT * 0.3, r: 170 };
  const avoid = [pond, { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, r: 90 }];

  const nodes = [];
  const kinds = [
    ['tree', 64], ['rock', 26], ['bush', 22], ['mushroom', 16], ['flint', 12],
  ];
  for (const [kind, count] of kinds) {
    const def = NODE_DEFS[kind];
    for (const p of scatter(rng, count, 70, avoid)) {
      nodes.push({
        kind,
        x: p.x,
        y: p.y,
        hp: def.hits,
        maxHp: def.hits,
        r: def.radius,
        phase: rng() * Math.PI * 2,
        tint: range(rng, -8, 8),
      });
    }
  }

  const flowers = [];
  for (let i = 0; i < 90; i++) {
    flowers.push({
      x: range(rng, 40, WORLD_WIDTH - 40),
      y: range(rng, 40, WORLD_HEIGHT - 40),
      hue: rangeInt(rng, 0, 3),
      phase: rng() * Math.PI * 2,
    });
  }

  // Soft grass patches for ground texture, placed once from the seed.
  const patches = [];
  for (let i = 0; i < 70; i++) {
    patches.push({
      x: range(rng, 0, WORLD_WIDTH),
      y: range(rng, 0, WORLD_HEIGHT),
      r: range(rng, 40, 130),
      shade: range(rng, -10, 10),
    });
  }

  return { seed, width: WORLD_WIDTH, height: WORLD_HEIGHT, nodes, flowers, patches, pond };
}

// A node is spent when its hits run out; trees leave a stump behind.
export function nodeSpent(node) {
  return node.hp <= 0;
}

export function nodeYield(node) {
  return NODE_DEFS[node.kind].yield;
}

export function nodeName(node) {
  return NODE_DEFS[node.kind].name;
}

export function clampToWorld(x, y, margin) {
  return {
    x: clamp(x, margin, WORLD_WIDTH - margin),
    y: clamp(y, margin, WORLD_HEIGHT - margin),
  };
}
