import { TILE } from './world.js';

export class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.r = 16;            // collision radius
    this.speed = 200;       // px/s
    this.dir = { x: 0, y: 1 };
    this.hp = 100; this.maxHp = 100;
    this.energy = 100; this.maxEnergy = 100;
    this.level = 1; this.xp = 0; this.xpNext = 50;
    this.score = 0;
    this.swing = 0;         // attack animation timer
    this.hurt = 0;          // damage flash timer
    this.facing = 1;        // bob animation
    this.moving = false;
  }
  xpFor(n) { this.xp += n; this.score += n; while (this.xp >= this.xpNext) { this.xp -= this.xpNext; this.level++; this.xpNext = Math.floor(this.xpNext * 1.4); this.maxHp += 10; this.hp = this.maxHp; } }
  damage(n) { this.hp = Math.max(0, this.hp - n); this.hurt = 0.4; }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  save() { return { x: this.x, y: this.y, hp: this.hp, maxHp: this.maxHp, energy: this.energy, level: this.level, xp: this.xp, xpNext: this.xpNext, score: this.score }; }
  load(d) { if (!d) return; Object.assign(this, d); }
}
