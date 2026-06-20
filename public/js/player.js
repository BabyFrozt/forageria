import { TILE } from './world.js';

export class Player {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.r = 16;
    this.speed = 200;
    this.dir = { x: 0, y: 1 };
    this.hp = 100; this.maxHp = 100;
    this.energy = 100; this.maxEnergy = 100;
    this.hunger = 100; this.maxHunger = 100;
    this.level = 1; this.xp = 0; this.xpNext = 50;
    this.score = 0;
    this.swing = 0;
    this.hurt = 0;
    this.facing = 1;
    this.moving = false;
    this.skillPoints = 0;
    this.skills = { miner: 0, warrior: 0, forager: 0, swift: 0, vitality: 0 };
  }

  xpFor(n) {
    this.xp += n; this.score += n;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = Math.floor(this.xpNext * 1.4);
      this.maxHp += 10;
      this.skillPoints++;
      this.hp = this.maxHp;
    }
  }

  damage(n) { this.hp = Math.max(0, this.hp - n); this.hurt = 0.4; }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // Returns actual movement speed with skill + hunger modifiers
  effectiveSpeed() {
    let spd = this.speed * (1 + this.skills.swift * 0.15);
    if (this.hunger < 20) spd *= 0.7;
    return spd;
  }

  save() {
    return {
      x: this.x, y: this.y, hp: this.hp, maxHp: this.maxHp,
      energy: this.energy, hunger: this.hunger,
      level: this.level, xp: this.xp, xpNext: this.xpNext, score: this.score,
      skillPoints: this.skillPoints, skills: { ...this.skills },
    };
  }

  load(d) {
    if (!d) return;
    Object.assign(this, d);
    if (!this.skills) this.skills = { miner: 0, warrior: 0, forager: 0, swift: 0, vitality: 0 };
    if (this.skillPoints == null) this.skillPoints = 0;
    if (this.hunger == null) this.hunger = 100;
  }
}
