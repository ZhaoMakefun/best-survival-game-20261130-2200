// Gloomwolves: the hollow's night threat. They hunt after dark, circle
// firelight instead of crossing it, and scatter when the spear bites.
import { dist, angleTo, clamp, range } from './rng.js';

export const WOLF_SPEED = 96;
export const WOLF_ATTACK_RANGE = 34;
export const WOLF_ATTACK_DAMAGE = 9;
export const WOLF_ATTACK_COOLDOWN = 1.1;

export function createWolf(x, y, rng) {
  return {
    x, y, r: 16,
    hp: 30, maxHp: 30,
    speed: WOLF_SPEED * range(rng, 0.9, 1.15),
    facing: 0,
    attackCooldown: 0,
    flash: 0,
    growled: false,
    walkPhase: rng() * 10,
    lunge: 0,
  };
}

// How many wolves the night should hold: more each day the survivor lasts.
export function desiredWolves(state) {
  if (state.daylight > 0.35) return 0;
  return Math.min(2 + state.day - 1, 6);
}

export function updateWolves(state, dt) {
  const p = state.player;
  const want = desiredWolves(state);
  state.spawnTimer -= dt;
  if (state.wolves.length < want && state.spawnTimer <= 0) {
    state.spawnTimer = 14;
    const ang = state.rng() * Math.PI * 2;
    const x = clamp(p.x + Math.cos(ang) * 620, 60, state.world.width - 60);
    const y = clamp(p.y + Math.sin(ang) * 620, 60, state.world.height - 60);
    state.wolves.push(createWolf(x, y, state.rng));
    state.audio.sfx('growl');
    state.addMessage('A howl rolls through the dark...');
  }

  for (const wolf of state.wolves) {
    if (wolf.flash > 0) wolf.flash -= dt;
    if (wolf.attackCooldown > 0) wolf.attackCooldown -= dt;
    if (wolf.lunge > 0) wolf.lunge -= dt;
    wolf.walkPhase += dt * 9;

    const d = dist(wolf.x, wolf.y, p.x, p.y);
    const toPlayer = angleTo(wolf.x, wolf.y, p.x, p.y);

    // Firelight is a wall: wolves pace its edge and will not cross it.
    let blocked = false;
    for (const s of state.structures) {
      if (s.type !== 'campfire' || s.fuel <= 0) continue;
      const fd = dist(wolf.x, wolf.y, s.x, s.y);
      if (fd < 150) {
        blocked = true;
        const away = angleTo(s.x, s.y, wolf.x, wolf.y);
        wolf.x += Math.cos(away) * wolf.speed * 0.7 * dt;
        wolf.y += Math.sin(away) * wolf.speed * 0.7 * dt;
        wolf.facing = away;
      }
    }
    // A lit torch keeps them at arm's length too.
    if (!blocked && p.torchLit && d < 80) blocked = true;

    if (!blocked) {
      wolf.facing = toPlayer;
      const step = wolf.speed * dt * (wolf.lunge > 0 ? 1.9 : 1);
      wolf.x += Math.cos(toPlayer) * step;
      wolf.y += Math.sin(toPlayer) * step;
      if (d < 240 && wolf.lunge <= 0 && state.rng() < dt * 0.5) wolf.lunge = 0.45;
    }

    if (d < WOLF_ATTACK_RANGE && wolf.attackCooldown <= 0) {
      wolf.attackCooldown = WOLF_ATTACK_COOLDOWN;
      p.hp = clamp(p.hp - WOLF_ATTACK_DAMAGE, 0, p.maxHp);
      p.hurtFlash = 0.35;
      state.audio.sfx('hurt');
      state.addMessage(`A wolf bites! -${WOLF_ATTACK_DAMAGE} health.`);
      if (p.hp <= 0) state.phase = 'over';
    }
  }

  // The dead leave meat behind.
  const before = state.wolves.length;
  state.wolves = state.wolves.filter((wolf) => {
    if (wolf.hp > 0) return true;
    state.inv.meat += 2;
    state.audio.sfx('wolfDie');
    state.addMessage('The wolf falls. +2 raw meat.');
    return false;
  });
  if (state.wolves.length < before && state.wolves.length === 0 && state.daylight <= 0.35) {
    state.addMessage('The night is quiet again... for now.');
  }
}
