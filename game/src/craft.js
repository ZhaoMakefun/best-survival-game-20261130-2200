// Items, equipment and crafting recipes for Emberfall Hollow.
// Gathering feeds crafting, crafting answers the night: fire keeps the
// wolves back, the spear drives them off, the lean-to mends the survivor.
export const ITEMS = {
  wood: { name: 'Wood', color: '#a4713a', food: 0, desc: 'Fuel and building material.' },
  stone: { name: 'Stone', color: '#9aa0a8', food: 0, desc: 'Hard grey stone for tools.' },
  berry: { name: 'Berries', color: '#d84a6b', food: 10, desc: 'Sweet, a little tart. Restores hunger.' },
  mushroom: { name: 'Mushroom', color: '#e8dcc8', food: 6, desc: 'Earthy. Restores a little hunger.' },
  flint: { name: 'Flint', color: '#5c5a58', food: 0, desc: 'Sharp sparks. Needed for a torch.' },
  meat: { name: 'Raw Meat', color: '#b0503c', food: 4, desc: 'Wolf meat. Cook it at a campfire.' },
  roastberry: { name: 'Roast Berries', color: '#e0703a', food: 26, desc: 'Warm and filling. Cooked at a campfire.' },
  roastmeat: { name: 'Roast Meat', color: '#c96a3a', food: 42, desc: 'A proper meal. Cooked at a campfire.' },
  bandage: { name: 'Bandage', color: '#f0e6d0', food: 0, heal: 30, desc: 'Mushroom salve and berry juice. Heals wounds.' },
  torch: { name: 'Torch', color: '#ffb347', food: 0, desc: 'A burning brand. Light for the dark, warmth for the cold.' },
  spear: { name: 'Spear', color: '#c9a86a', food: 0, desc: 'A sharpened wooden spear. Swing with SPACE or click.' },
};

// Hotbar order: everything the survivor can carry, in one row.
export const HOTBAR = [
  'wood', 'stone', 'berry', 'mushroom', 'flint', 'meat',
  'roastberry', 'roastmeat', 'bandage', 'torch', 'spear',
];

export const RECIPES = [
  {
    id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 },
    desc: 'Light and warmth. Wolves will not cross its glow.',
    needsFire: false, builds: 'campfire',
  },
  {
    id: 'torch', name: 'Torch', cost: { wood: 2, flint: 1 },
    desc: 'Carry light with you. Press F to light or douse it.',
    needsFire: false, gives: 'torch',
  },
  {
    id: 'spear', name: 'Spear', cost: { wood: 3, stone: 1 },
    desc: 'A weapon. Without it a wolf is a bad argument.',
    needsFire: false, gives: 'spear',
  },
  {
    id: 'leanto', name: 'Lean-to', cost: { wood: 6, stone: 2 },
    desc: 'A roof of logs. Rest near it to mend wounds and warm up.',
    needsFire: false, builds: 'leanto',
  },
  {
    id: 'roastberry', name: 'Roast Berries', cost: { berry: 2 },
    desc: 'Cook berries at a campfire. Much more filling raw.',
    needsFire: true, gives: 'roastberry',
  },
  {
    id: 'roastmeat', name: 'Roast Meat', cost: { meat: 1 },
    desc: 'Cook wolf meat at a campfire. A proper meal.',
    needsFire: true, gives: 'roastmeat',
  },
  {
    id: 'bandage', name: 'Bandage', cost: { mushroom: 1, berry: 1 },
    desc: 'Field dressing. Heals 30 health when used.',
    needsFire: false, gives: 'bandage',
  },
];

export function emptyInventory() {
  const inv = {};
  for (const id of Object.keys(ITEMS)) inv[id] = 0;
  return inv;
}

export function canAfford(inv, cost) {
  for (const [id, n] of Object.entries(cost)) {
    if ((inv[id] || 0) < n) return false;
  }
  return true;
}

export function payCost(inv, cost) {
  for (const [id, n] of Object.entries(cost)) inv[id] -= n;
}

export function recipeAvailable(state, recipe) {
  if (!canAfford(state.inv, recipe.cost)) return false;
  if (recipe.needsFire && !state.nearFire) return false;
  if (recipe.gives === 'torch' && state.inv.torch > 0) return false;
  if (recipe.gives === 'spear' && state.inv.spear > 0) return false;
  return true;
}

// Crafting a recipe: pay, then place a structure or hand over an item.
export function craftRecipe(state, recipe) {
  payCost(state.inv, recipe.cost);
  if (recipe.builds) {
    const angle = state.player.facing;
    const x = state.player.x + Math.cos(angle) * 64;
    const y = state.player.y + Math.sin(angle) * 64;
    const placed = { type: recipe.builds, x, y, fuel: recipe.builds === 'campfire' ? 100 : 0 };
    state.structures.push(placed);
    return placed;
  }
  state.inv[recipe.gives] += 1;
  return null;
}
