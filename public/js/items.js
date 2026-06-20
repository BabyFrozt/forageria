// Item definitions, drop tables and crafting recipes.
// `icon` maps to a procedurally drawn (or PNG-overridden) sprite key.

export const ITEMS = {
  wood:    { name: 'Wood',         color: '#a9744f', icon: 'wood' },
  stone:   { name: 'Stone',        color: '#9aa3ad', icon: 'stone' },
  copper:  { name: 'Copper Ore',   color: '#d08a4f', icon: 'copper' },
  iron:    { name: 'Iron Ore',     color: '#b8c0c8', icon: 'iron' },
  fiber:   { name: 'Fiber',        color: '#7fb84f', icon: 'fiber' },
  berry:   { name: 'Berry',        color: '#e0556b', icon: 'berry',  food: true, heal: 5,  hunger: 20 },
  jelly:   { name: 'Slime Jelly',  color: '#67d089', icon: 'jelly' },
  coin:    { name: 'Coin',         color: '#f5c542', icon: 'coin' },
  fish:    { name: 'Fish',         color: '#5ba8d0', icon: 'fish',   food: true, heal: 15, hunger: 40 },
  seeds:   { name: 'Berry Seeds',  color: '#a8d45b', icon: 'berry' },  // reuse berry icon (small variant)
  crown:   { name: 'Slime Crown',  color: '#ffd700', icon: 'coin',   rare: true },

  // crafted
  plank:      { name: 'Plank',       color: '#c79a6b', icon: 'plank' },
  brick:      { name: 'Stone Brick', color: '#c2c9d1', icon: 'brick' },
  copper_bar: { name: 'Copper Bar',  color: '#e09a5f', icon: 'copper_bar' },
  iron_bar:   { name: 'Iron Bar',    color: '#cdd6df', icon: 'iron_bar' },
  pickaxe: { name: 'Sturdy Pickaxe', color: '#c9a36b', icon: 'pickaxe', tool: 'pickaxe', power: 2 },
  axe:     { name: 'Sturdy Axe',     color: '#c9a36b', icon: 'axe',     tool: 'axe',     power: 2 },
  sword:   { name: 'Iron Sword',     color: '#dfe6ee', icon: 'sword',   weapon: true,    power: 3 },
  bread:   { name: 'Bread',          color: '#e0b25f', icon: 'bread',   food: true, heal: 20, hunger: 50 },
  torch:   { name: 'Torch',          color: '#f7b14a', icon: 'torch',   light: true },
};

// Recipes: { out, qty, cost: {item: n} }
export const RECIPES = [
  { id: 'plank',      out: 'plank',      qty: 2, cost: { wood: 1 } },
  { id: 'brick',      out: 'brick',      qty: 1, cost: { stone: 2 } },
  { id: 'copper_bar', out: 'copper_bar', qty: 1, cost: { copper: 3 } },
  { id: 'iron_bar',   out: 'iron_bar',   qty: 1, cost: { iron: 3 } },
  { id: 'torch',      out: 'torch',      qty: 2, cost: { wood: 1, fiber: 1 } },
  { id: 'bread',      out: 'bread',      qty: 1, cost: { berry: 2, fiber: 1 } },
  { id: 'axe',        out: 'axe',        qty: 1, cost: { plank: 2, fiber: 2 } },
  { id: 'pickaxe',    out: 'pickaxe',    qty: 1, cost: { plank: 2, stone: 2 } },
  { id: 'sword',      out: 'sword',      qty: 1, cost: { iron_bar: 2, plank: 1 } },
];

// Drop tables used by rollDrops().
export const DROPS = {
  tree:      [{ item: 'wood',  min: 2, max: 4 }, { item: 'fiber', min: 0, max: 1 }],
  rock:      [{ item: 'stone', min: 2, max: 4 }],
  copper:    [{ item: 'copper', min: 2, max: 3 }, { item: 'stone', min: 0, max: 1 }],
  iron:      [{ item: 'iron',   min: 2, max: 3 }, { item: 'stone', min: 0, max: 1 }],
  bush:      [{ item: 'berry', min: 1, max: 3 }, { item: 'fiber', min: 1, max: 2 }, { item: 'seeds', min: 0, max: 1 }],
  slime:     [{ item: 'jelly', min: 1, max: 2 }, { item: 'coin',  min: 1, max: 1 }],
  king_slime:[{ item: 'jelly', min: 4, max: 6 }, { item: 'coin',  min: 20, max: 30 }, { item: 'crown', min: 1, max: 1 }],
  farm:      [{ item: 'berry', min: 3, max: 5 }, { item: 'seeds', min: 1, max: 1 }],
};
