import { ITEMS, RECIPES } from './items.js';

export class Inventory {
  constructor() {
    this.items = {};       // id -> count
    this.equipped = null;  // tool/weapon id
  }
  add(id, n = 1) {
    this.items[id] = (this.items[id] || 0) + n;
    // auto-equip first tool/weapon picked up or crafted
    const it = ITEMS[id];
    if (!this.equipped && it && (it.tool || it.weapon)) this.equipped = id;
  }
  count(id) { return this.items[id] || 0; }
  has(cost) { return Object.entries(cost).every(([k, v]) => this.count(k) >= v); }
  remove(id, n = 1) {
    this.items[id] = Math.max(0, (this.items[id] || 0) - n);
    if (this.items[id] === 0) delete this.items[id];
  }
  craft(recipeId) {
    const r = RECIPES.find((x) => x.id === recipeId);
    if (!r || !this.has(r.cost)) return false;
    for (const [k, v] of Object.entries(r.cost)) this.remove(k, v);
    this.add(r.out, r.qty);
    return true;
  }
  toolPower(kind) {
    if (!this.equipped) return 1;
    const it = ITEMS[this.equipped];
    if (it && it.tool === kind) return 1 + (it.power || 0);
    return 1;
  }
  weaponPower() {
    const it = this.equipped && ITEMS[this.equipped];
    return it && it.weapon ? 1 + (it.power || 0) : 1;
  }
  save() { return { items: this.items, equipped: this.equipped }; }
  load(d) { if (d) { this.items = d.items || {}; this.equipped = d.equipped || null; } }
}
