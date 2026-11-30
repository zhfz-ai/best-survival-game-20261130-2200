// EMBERFALL — the inventory and everything it makes: gathering pays in,
// crafting spends, and each recipe knows what it builds or uses.
import { FOOD, ITEMS, RECIPES } from './config.js';

/** A fresh, empty inventory: every item id maps to a count. */
export function createInventory() {
  const inv = {};
  for (const id of Object.keys(ITEMS)) inv[id] = 0;
  return inv;
}

export function countItem(inv, id) {
  return inv[id] ?? 0;
}

export function addItem(inv, id, n) {
  inv[id] = (inv[id] ?? 0) + n;
  return inv[id];
}

export function removeItem(inv, id, n) {
  inv[id] = Math.max(0, (inv[id] ?? 0) - n);
  return inv[id];
}

/** True when the inventory holds every part of `cost`. */
export function canAfford(inv, cost) {
  return Object.entries(cost).every(([id, n]) => (inv[id] ?? 0) >= n);
}

/** Spend `cost` from the inventory. Call only after canAfford. */
export function payCost(inv, cost) {
  for (const [id, n] of Object.entries(cost)) removeItem(inv, id, n);
}

/** One line of the crafting panel: name, cost, whether it can be made now. */
export function recipeState(inv, recipe) {
  return {
    ...recipe,
    affordable: canAfford(inv, recipe.cost),
    costText: Object.entries(recipe.cost)
      .map(([id, n]) => `${n} ${ITEMS[id].label}`)
      .join(' + '),
  };
}

export function listRecipes(inv) {
  return RECIPES.map((r) => recipeState(inv, r));
}

export function findRecipe(id) {
  return RECIPES.find((r) => r.id === id) ?? null;
}

/** Eat one `id` of food: returns hunger restored, or 0 when not edible. */
export function eatFood(inv, id) {
  const value = FOOD[id];
  if (!value || (inv[id] ?? 0) <= 0) return 0;
  removeItem(inv, id, 1);
  return value;
}

/** How many different item kinds the inventory holds (for the score). */
export function inventoryVariety(inv) {
  return Object.values(inv).filter((n) => n > 0).length;
}
