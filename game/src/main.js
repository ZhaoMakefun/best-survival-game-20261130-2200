// Emberfall Hollow — entry point and game loop.
// A top-down survival game: gather by day, craft fire and shelter, and
// endure the wolves after dark. Static files only, no network, no library.
import { mulberry32, clamp, dist } from './rng.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createPlayer, updatePlayer, swingWeapon, resolveSwing, useSelectedItem, nearestNode } from './player.js';
import { updateWolves } from './wolves.js';
import { ITEMS, HOTBAR, RECIPES, recipeAvailable, craftRecipe, emptyInventory } from './craft.js';
import { drawGame } from './render.js';
import { applyShot } from './shots.js';

export const WORLD_SEED = 20261130;
export const DAY_SECONDS = 150;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const statusEl = document.getElementById('status');

function daylightAt(timeOfDay) {
  return clamp(0.5 + 0.5 * Math.cos((timeOfDay - 0.25) * Math.PI * 2), 0, 1);
}

function createState() {
  const world = createWorld(WORLD_SEED);
  const state = {
    world,
    rng: mulberry32(WORLD_SEED + 7),
    phase: 'title',
    clock: 0,
    day: 1,
    timeOfDay: 0.06,
    daylight: daylightAt(0.06),
    rain: 0,
    weatherTimer: 40,
    player: createPlayer(world.width / 2, world.height / 2 + 40),
    inv: emptyInventory(),
    structures: [],
    wolves: [],
    spawnTimer: 8,
    messages: [],
    selectedItem: 'wood',
    craftOpen: false,
    nearFire: false,
    nearShelter: false,
    nearestNode: null,
    feedCooldown: 0,
    shotMode: false,
    itemDefs: ITEMS,
    cam: { x: 0, y: 0 },
    hotbarRects: [],
    craftRects: [],
    audio,
  };
  state.addMessage = (text) => {
    state.messages.push({ text, at: state.clock });
    if (state.messages.length > 5) state.messages.shift();
    if (statusEl) statusEl.textContent = text;
  };
  return state;
}

let state = createState();

// Screenshot mode: ?shot=day|night|craft|storm stages a fixed moment.
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  const label = applyShot(state, shotName);
  state.addMessage(label);
  window.__shot = shotName;
}

// Key edges: actions that fire once per press, not while held.
const edge = (code) => input.consumePress(code);

function selectHotbar(index) {
  const id = HOTBAR[index];
  if (!id) return;
  state.selectedItem = id;
  if (id === 'spear' && state.inv.spear > 0) state.player.spearEquipped = true;
  if (id === 'torch' && state.inv.torch > 0) state.player.torchLit = true;
}

function handleClick(click) {
  if (!click) return;
  audio.ensure();
  if (state.phase === 'title') {
    state.phase = 'playing';
    state.addMessage('Day 1 — gather wood, stone and food before dark.');
    return;
  }
  if (state.phase === 'over') return;
  if (state.craftOpen) {
    for (const rect of state.craftRects) {
      if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
        tryCraft(rect.recipe);
        return;
      }
    }
  }
  for (const rect of state.hotbarRects) {
    if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
      selectHotbar(HOTBAR.indexOf(rect.id));
      return;
    }
  }
  // A click on the world swings the weapon.
  if (state.phase === 'playing') {
    const wx = click.x + state.cam.x;
    const wy = click.y + state.cam.y;
    state.player.facing = Math.atan2(wy - state.player.y, wx - state.player.x);
    swingWeapon(state);
  }
}

function tryCraft(recipe) {
  if (!recipeAvailable(state, recipe)) {
    audio.sfx('denied');
    state.addMessage(recipe.needsFire && !state.nearFire
      ? `${recipe.name} needs a campfire nearby.`
      : `Not enough for ${recipe.name}.`);
    return;
  }
  const placed = craftRecipe(state, recipe);
  audio.sfx(recipe.builds ? 'build' : 'craft');
  if (placed) state.addMessage(`Built a ${recipe.name}!`);
  else state.addMessage(`Crafted ${recipe.name}.`);
}

function update(dt) {
  state.clock += dt;

  if (state.phase === 'playing' && !state.shotMode) {
    // Day cycle.
    const before = state.timeOfDay;
    state.timeOfDay += dt / DAY_SECONDS;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
      audio.sfx('dawn');
      state.addMessage(`Day ${state.day} dawns. The hollow stirs.`);
    }
    state.daylight = daylightAt(state.timeOfDay);
    void before;

    // Weather: rain comes and goes.
    state.weatherTimer -= dt;
    if (state.weatherTimer <= 0) {
      state.weatherTimer = 25 + state.rng() * 40;
      state.rain = state.rng() < 0.35 ? 0.5 + state.rng() * 0.5 : 0;
      if (state.rain > 0) state.addMessage('Rain moves in — warmth drains faster.');
    }
  } else if (state.shotMode) {
    state.daylight = daylightAt(state.timeOfDay);
  }

  // Proximity flags drive warmth, healing and crafting.
  const p = state.player;
  state.nearFire = state.structures.some(
    (s) => s.type === 'campfire' && s.fuel > 0 && dist(p.x, p.y, s.x, s.y) < 175,
  );
  state.nearShelter = state.structures.some(
    (s) => s.type === 'leanto' && dist(p.x, p.y, s.x, s.y) < 115,
  );
  state.nearestNode = nearestNode(state);

  if (state.phase === 'playing') {
    // Feeding a campfire: E near a lit fire with wood in hand.
    if (state.feedCooldown > 0) state.feedCooldown -= dt;
    const fire = state.structures.find(
      (s) => s.type === 'campfire' && dist(p.x, p.y, s.x, s.y) < 90,
    );
    if (fire && !state.nearestNode && input.pressed('KeyE') && state.inv.wood > 0 && state.feedCooldown <= 0) {
      state.inv.wood -= 1;
      fire.fuel = clamp(fire.fuel + 30, 0, 100);
      state.feedCooldown = 0.4;
      audio.sfx('fire');
      state.addMessage('Fed the fire. It burns brighter.');
    }

    // Campfires burn down (frozen in screenshot mode so the frame is stable).
    for (const s of state.structures) {
      if (s.type === 'campfire' && s.fuel > 0 && !state.shotMode) {
        s.fuel = Math.max(0, s.fuel - dt * 0.5);
        if (s.fuel === 0) state.addMessage('The campfire has gone out.');
      }
    }

    if (!state.shotMode) updatePlayer(state, input, dt);
    resolveSwing(state);
    if (!state.shotMode) updateWolves(state, dt);

    // Hotkeys.
    if (edge('KeyC')) state.craftOpen = !state.craftOpen;
    if (edge('KeyF')) useSelectedItem(state);
    if (edge('KeyM')) {
      audio.setMuted(!audio.muted);
      state.addMessage(audio.muted ? 'Sound muted.' : 'Sound on.');
    }
    if (edge('Space')) swingWeapon(state);
    const digits = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'];
    digits.forEach((code, i) => {
      if (edge(code)) selectHotbar(i);
    });
    if (state.craftOpen) {
      RECIPES.forEach((recipe, i) => {
        if (edge(digits[i])) tryCraft(recipe);
      });
    }
  }

  if (state.phase === 'over' && edge('KeyR')) {
    state = createState();
    state.phase = 'playing';
    state.addMessage('Day 1 — gather wood, stone and food before dark.');
  }

  const click = input.takeClick();
  handleClick(click);

  // Ambient beds follow the world.
  audio.update(dt, state.nearFire, state.rain);
  input.endFrame();
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let frames = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  drawGame(ctx, state, canvas.width, canvas.height, state.clock);
  frames += 1;
  if (frames === 3) window.__gameReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
