// Deterministic screenshot states for Emberfall Hollow. Each shot stages
// the same seeded world into one readable moment — a day of gathering, a
// night by the fire, the craft menu, a storm at dusk — and freezes the
// clock so the frame is stable. Nothing here is composited: the game
// itself renders every pixel.
import { dist } from './rng.js';
import { createWolf } from './wolves.js';

function nearestKind(state, kind) {
  let best = null;
  let bestD = Infinity;
  for (const node of state.world.nodes) {
    if (node.kind !== kind || node.hp <= 0) continue;
    const d = dist(state.player.x, state.player.y, node.x, node.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

function movePlayerNear(state, node, dx, dy) {
  state.player.x = node.x + dx;
  state.player.y = node.y + dy;
  state.player.facing = Math.atan2(node.y - state.player.y, node.x - state.player.x);
}

function placeCampfire(state, x, y, fuel = 100) {
  state.structures.push({ type: 'campfire', x, y, fuel });
}

function placeLeanto(state, x, y) {
  state.structures.push({ type: 'leanto', x, y, fuel: 0 });
}

// Stage one named shot. Returns a short label for the screenshot log.
export function applyShot(state, name) {
  state.shotMode = true;
  state.phase = 'playing';
  state.craftOpen = false;
  const p = state.player;

  if (name === 'day') {
    state.day = 1;
    state.timeOfDay = 0.3;
    state.rain = 0;
    p.hp = 96; p.hunger = 82; p.warmth = 94;
    state.inv.wood = 6; state.inv.stone = 4; state.inv.berry = 3;
    state.inv.mushroom = 2; state.inv.flint = 1;
    const tree = nearestKind(state, 'tree');
    movePlayerNear(state, tree, -40, 30);
    p.gathering = tree;
    p.gatherProgress = 0.62;
    state.selectedItem = 'wood';
    state.addMessage('+2 wood from Pine');
    state.addMessage('Morning light. The hollow is quiet.');
    return 'Day 1, late morning — gathering wood';
  }

  if (name === 'night') {
    state.day = 1;
    state.timeOfDay = 0.78;
    state.rain = 0;
    p.hp = 82; p.hunger = 64; p.warmth = 58;
    state.inv.wood = 3; state.inv.stone = 2; state.inv.spear = 1;
    state.inv.roastberry = 2; state.inv.berry = 1;
    p.spearEquipped = true;
    p.torchLit = true;
    state.selectedItem = 'spear';
    placeCampfire(state, p.x + 60, p.y - 40, 82);
    // Three wolves pace the edge of the firelight.
    const fire = state.structures[0];
    const angles = [0.4, 2.4, 4.4];
    for (const a of angles) {
      const wolf = createWolf(fire.x + Math.cos(a) * 155, fire.y + Math.sin(a) * 155, state.rng);
      wolf.facing = Math.atan2(p.y - wolf.y, p.x - wolf.x);
      state.wolves.push(wolf);
    }
    state.addMessage('A howl rolls through the dark...');
    state.addMessage('Night falls — stay by the fire');
    return 'Night — campfire, torch and three wolves';
  }

  if (name === 'craft') {
    state.day = 2;
    state.timeOfDay = 0.14;
    state.rain = 0;
    p.hp = 100; p.hunger = 88; p.warmth = 96;
    state.inv.wood = 11; state.inv.stone = 6; state.inv.berry = 4;
    state.inv.mushroom = 3; state.inv.flint = 2; state.inv.meat = 2;
    state.inv.spear = 1; state.inv.torch = 1;
    p.spearEquipped = true;
    state.selectedItem = 'spear';
    placeCampfire(state, p.x - 70, p.y + 30, 90);
    placeLeanto(state, p.x + 90, p.y + 60);
    state.craftOpen = true;
    state.addMessage('Built a lean-to. The hollow feels safer.');
    return 'Morning of day 2 — lean-to built, craft menu open';
  }

  if (name === 'storm') {
    state.day = 2;
    state.timeOfDay = 0.52;
    state.rain = 0.85;
    p.hp = 74; p.hunger = 41; p.warmth = 63;
    state.inv.wood = 5; state.inv.stone = 3; state.inv.roastmeat = 2;
    state.inv.bandage = 1; state.inv.torch = 1;
    p.torchLit = true;
    state.selectedItem = 'roastmeat';
    placeCampfire(state, p.x - 60, p.y - 50, 64);
    placeLeanto(state, p.x + 70, p.y + 40);
    state.addMessage('Rain — warmth drains faster');
    state.addMessage('Cooked at the campfire. A proper meal.');
    return 'Dusk storm — shelter, fire and a meal';
  }

  return 'Unknown shot';
}
