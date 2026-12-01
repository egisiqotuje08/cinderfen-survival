// Inventory storage, resource deltas, and food consumption for Cinderfen.

import { INVENTORY_ORDER } from './config.js';

export function createInventory() {
  const counts = {};
  for (const id of INVENTORY_ORDER) counts[id] = 0;
  counts.wood = 2;
  counts.berry = 1;
  return counts;
}

export function addItem(inventory, itemId, amount = 1) {
  inventory[itemId] = (inventory[itemId] || 0) + amount;
}

export function hasCost(inventory, cost) {
  for (const [id, needed] of Object.entries(cost)) {
    if ((inventory[id] || 0) < needed) return false;
  }
  return true;
}

export function spendCost(inventory, cost) {
  if (!hasCost(inventory, cost)) return false;
  for (const [id, needed] of Object.entries(cost)) {
    inventory[id] -= needed;
  }
  return true;
}

export function consumeBestFood(player, inventory) {
  if ((inventory.stew || 0) > 0) {
    inventory.stew -= 1;
    player.hunger = Math.min(100, player.hunger + 45);
    player.warmth = Math.min(100, player.warmth + 30);
    player.hp = Math.min(player.maxHp, player.hp + 20);
    return { item: 'Spiced Stew', text: '+45 Hunger +30 Warmth' };
  }
  if ((inventory.berry || 0) > 0) {
    inventory.berry -= 1;
    player.hunger = Math.min(100, player.hunger + 14);
    player.hp = Math.min(player.maxHp, player.hp + 4);
    return { item: 'Glowberry', text: '+14 Hunger' };
  }
  return null;
}
