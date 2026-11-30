// The survivor: movement, gathering, hunger, warmth and health.
// One update per frame; the rules that keep the hollow dangerous live here.
import { clamp, dist } from './rng.js';
import { nodeYield, nodeName, nodeSpent } from './world.js';

export const PLAYER_SPEED = 175;
export const GATHER_TIME = 0.85;
export const GATHER_RANGE = 78;

export function createPlayer(x, y) {
  return {
    x, y,
    r: 18,
    facing: -Math.PI / 2,
    moving: false,
    walkPhase: 0,
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    warmth: 100, maxWarmth: 100,
    swing: 0, swingMax: 0.32, swingHitDone: false,
    gathering: null, gatherProgress: 0,
    torchLit: false,
    spearEquipped: false,
    hurtFlash: 0,
    healFlash: 0,
  };
}

// Nearest gatherable node in reach, or null.
export function nearestNode(state) {
  let best = null;
  let bestD = GATHER_RANGE;
  for (const node of state.world.nodes) {
    if (nodeSpent(node)) continue;
    const d = dist(state.player.x, state.player.y, node.x, node.y) - node.r;
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

export function updatePlayer(state, input, dt) {
  const p = state.player;

  // Movement, blocked by solid nodes and structures.
  const mv = input.moveVector();
  p.moving = mv.x !== 0 || mv.y !== 0;
  if (p.moving) {
    const nx = p.x + mv.x * PLAYER_SPEED * dt;
    const ny = p.y + mv.y * PLAYER_SPEED * dt;
    p.facing = Math.atan2(mv.y, mv.x);
    p.walkPhase += dt * 11;
    if (!blocked(state, nx, p.y)) p.x = nx;
    if (!blocked(state, p.x, ny)) p.y = ny;
    const c = { x: p.x, y: p.y };
    const clamped = clampToWorld(state, c);
    p.x = clamped.x;
    p.y = clamped.y;
    p.gathering = null;
    p.gatherProgress = 0;
  }

  // Gathering: hold E near a node and the work fills up.
  const target = nearestNode(state);
  if (input.pressed('KeyE') && target) {
    if (p.gathering !== target) { p.gathering = target; p.gatherProgress = 0; }
    p.gatherProgress += dt / GATHER_TIME;
    p.facing = Math.atan2(target.y - p.y, target.x - p.x);
    if (p.gatherProgress >= 1) {
      p.gatherProgress = 0;
      target.hp -= 1;
      const got = nodeYield(target);
      for (const [id, n] of Object.entries(got)) state.inv[id] += n;
      state.audio.sfx('chop');
      state.addMessage(`+${Object.entries(got).map(([id, n]) => `${n} ${id}`).join(', ')} from ${nodeName(target)}`);
      if (nodeSpent(target)) state.addMessage(`${nodeName(target)} is spent.`);
    }
  } else {
    p.gathering = null;
    p.gatherProgress = 0;
  }

  // Swing timer for the spear (or a bare-handed shove).
  if (p.swing > 0) p.swing -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (p.healFlash > 0) p.healFlash -= dt;

  // Needs: hunger always drains; warmth drains in the dark and the rain,
  // and comes back by firelight, torchlight or a lean-to roof.
  const night = 1 - state.daylight;
  p.hunger = clamp(p.hunger - dt * 0.55, 0, p.maxHunger);
  let warmthRate = -night * 2.2 - state.rain * 1.6;
  if (state.nearFire) warmthRate = 6;
  else if (p.torchLit) warmthRate = Math.max(warmthRate, 1.5);
  else if (state.nearShelter) warmthRate = Math.max(warmthRate, 4);
  p.warmth = clamp(p.warmth + warmthRate * dt, 0, p.maxWarmth);

  // Starving or freezing eats health; a full belly and a roof mend it.
  let hpRate = 0;
  if (p.hunger <= 0) hpRate -= 3;
  if (p.warmth <= 0) hpRate -= 4;
  if (p.hunger > 60 && p.warmth > 40) hpRate += 0.8;
  if (state.nearShelter) hpRate += 1.6;
  p.hp = clamp(p.hp + hpRate * dt, 0, p.maxHp);

  if (p.hp <= 0) state.phase = 'over';
}

function clampToWorld(state, c) {
  const m = 30;
  return {
    x: clamp(c.x, m, state.world.width - m),
    y: clamp(c.y, m, state.world.height - m),
  };
}

function blocked(state, x, y) {
  for (const node of state.world.nodes) {
    if (nodeSpent(node)) continue;
    if (node.kind !== 'tree' && node.kind !== 'rock') continue;
    if (dist(x, y, node.x, node.y) < node.r * 0.7 + 14) return true;
  }
  for (const s of state.structures) {
    if (s.type === 'campfire' && dist(x, y, s.x, s.y) < 26) return true;
    if (s.type === 'leanto' && dist(x, y, s.x, s.y) < 34) return true;
  }
  return false;
}

// Attack: a swing in the facing direction; wolves caught in the arc bleed.
export function swingWeapon(state) {
  const p = state.player;
  if (p.swing > 0) return;
  p.swing = p.swingMax;
  p.swingHitDone = false;
  state.audio.sfx('swing');
}

export function resolveSwing(state) {
  const p = state.player;
  if (p.swing <= 0 || p.swingHitDone) return;
  p.swingHitDone = true;
  const reach = p.spearEquipped ? 96 : 62;
  const damage = p.spearEquipped ? 16 : 6;
  let hitAny = false;
  for (const wolf of state.wolves) {
    const d = dist(p.x, p.y, wolf.x, wolf.y);
    if (d > reach + wolf.r) continue;
    const ang = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    let diff = Math.abs(ang - p.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 1.1) {
      wolf.hp -= damage;
      wolf.flash = 0.15;
      const kx = Math.cos(ang) * 220;
      const ky = Math.sin(ang) * 220;
      wolf.x += kx * 0.12;
      wolf.y += ky * 0.12;
      hitAny = true;
      state.audio.sfx('wolfHit');
    }
  }
  if (hitAny) state.addMessage(p.spearEquipped ? 'The spear finds fur!' : 'You shove the beast back!');
}

// Eating and healing from the hotbar.
export function useSelectedItem(state) {
  const p = state.player;
  const id = state.selectedItem;
  if (!id) return;
  if (id === 'torch') {
    if (state.inv.torch <= 0) return;
    p.torchLit = !p.torchLit;
    state.audio.sfx('fire');
    state.addMessage(p.torchLit ? 'Torch lit. The dark steps back.' : 'Torch doused.');
    return;
  }
  if (id === 'spear') {
    if (state.inv.spear <= 0) return;
    p.spearEquipped = !p.spearEquipped;
    state.addMessage(p.spearEquipped ? 'Spear readied.' : 'Spear lowered.');
    return;
  }
  const item = state.itemDefs[id];
  if (!item) return;
  if (item.food > 0) {
    if (state.inv[id] <= 0) return;
    if (p.hunger >= p.maxHunger && item.food > 0 && id !== 'bandage') {
      state.addMessage('Already full.');
      return;
    }
    state.inv[id] -= 1;
    p.hunger = clamp(p.hunger + item.food, 0, p.maxHunger);
    p.healFlash = 0.3;
    state.audio.sfx('eat');
    state.addMessage(`Ate ${item.name}. Hunger +${item.food}.`);
    return;
  }
  if (item.heal) {
    if (state.inv[id] <= 0) return;
    if (p.hp >= p.maxHp) { state.addMessage('No wounds to dress.'); return; }
    state.inv[id] -= 1;
    p.hp = clamp(p.hp + item.heal, 0, p.maxHp);
    p.healFlash = 0.4;
    state.audio.sfx('craft');
    state.addMessage(`Bandaged. Health +${item.heal}.`);
  }
}
