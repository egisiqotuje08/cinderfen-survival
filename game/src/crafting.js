// Crafting recipes, structure placement, fire stoking, and upgrade unlocks.

import { RECIPES } from './config.js';
import { addItem, hasCost, spendCost } from './inventory.js';
import { isPointInPond } from './world.js';

export function getRecipeById(recipeId) {
  return RECIPES.find((r) => r.id === recipeId) || null;
}

export function canPlaceStructure(world, x, y, radius = 22) {
  if (x < 70 || x > world.width - 70 || y < 70 || y > world.height - 70) return false;
  if (isPointInPond(world, x, y, radius)) return false;
  for (const s of world.structures) {
    if (Math.hypot(x - s.x, y - s.y) < radius + s.radius + 8) return false;
  }
  for (const n of world.nodes) {
    if (Math.hypot(x - n.x, y - n.y) < radius + n.radius + 4) return false;
  }
  return true;
}

export function craftInstantRecipe(recipeId, player, inventory, world, spawnText) {
  const recipe = getRecipeById(recipeId);
  if (!recipe || recipe.kind === 'structure') return false;

  if (recipe.id === 'spear' && player.hasSpear) {
    spawnText(world, player.x, player.y - 34, 'Ember Spear equipped', '#f2c879');
    return false;
  }
  if (recipe.id === 'cloak' && player.hasCloak) {
    spawnText(world, player.x, player.y - 34, 'Woven Cloak worn', '#f2c879');
    return false;
  }
  if (!spendCost(inventory, recipe.cost)) {
    spawnText(world, player.x, player.y - 34, 'Need more materials', '#eb7b6b');
    return false;
  }

  if (recipe.id === 'spear') {
    player.hasSpear = true;
    spawnText(world, player.x, player.y - 36, 'Forged Ember Spear!', '#ffb957');
  } else if (recipe.id === 'cloak') {
    player.hasCloak = true;
    spawnText(world, player.x, player.y - 36, 'Wove Ember Cloak!', '#9ce09a');
  } else if (recipe.id === 'stew') {
    addItem(inventory, 'stew', 1);
    spawnText(world, player.x, player.y - 36, '+1 Spiced Stew', '#ffd37d');
  }
  return true;
}

export function placeStructure(recipeId, x, y, world, inventory, spawnText) {
  const recipe = getRecipeById(recipeId);
  if (!recipe || recipe.kind !== 'structure') return null;
  if (!hasCost(inventory, recipe.cost)) {
    spawnText(world, x, y - 24, 'Not enough resources', '#eb7b6b');
    return null;
  }
  const radius = recipe.id === 'shelter' ? 34 : recipe.id === 'barricade' ? 22 : 20;
  if (!canPlaceStructure(world, x, y, radius)) {
    spawnText(world, x, y - 24, 'Blocked ground', '#eb7b6b');
    return null;
  }
  spendCost(inventory, recipe.cost);
  const structure = {
    id: world.nextEntityId++,
    kind: recipe.id,
    name: recipe.name,
    x,
    y,
    radius,
    hp: recipe.maxHp,
    maxHp: recipe.maxHp,
    fuel: recipe.maxFuel ?? 100,
    maxFuel: recipe.maxFuel ?? 100,
    lightRadius: recipe.lightRadius || 0,
    thorns: recipe.thorns || 0,
    hitFlash: 0,
    flickerSeed: (world.nextEntityId * 1.7) % 10,
  };
  world.structures.push(structure);
  spawnText(world, x, y - 30, `Built ${recipe.name}`, '#ffd685');
  return structure;
}

export function stokeNearestCampfire(player, world, inventory, spawnText) {
  let nearest = null;
  let bestDist = 110;
  for (const s of world.structures) {
    if (s.kind !== 'campfire') continue;
    const d = Math.hypot(s.x - player.x, s.y - player.y);
    if (d < bestDist) {
      bestDist = d;
      nearest = s;
    }
  }
  if (!nearest) return false;
  if ((inventory.wood || 0) < 1) {
    spawnText(world, nearest.x, nearest.y - 28, 'Need 1 Charwood', '#eb7b6b');
    return false;
  }
  inventory.wood -= 1;
  nearest.fuel = Math.min(nearest.maxFuel, nearest.fuel + 38);
  spawnText(world, nearest.x, nearest.y - 28, 'Stoked Fire (+38% Fuel)', '#ffb347');
  return true;
}

export function updateStructures(world, weather, dt) {
  const stormDrain = weather.kind === 'storm' ? 1.85 : 1.0;
  for (let i = world.structures.length - 1; i >= 0; i--) {
    const s = world.structures[i];
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 4);
    if (s.kind === 'campfire' && s.fuel > 0) {
      s.fuel = Math.max(0, s.fuel - dt * 1.45 * stormDrain);
    }
    if (s.hp <= 0) {
      world.structures.splice(i, 1);
    }
  }
}
