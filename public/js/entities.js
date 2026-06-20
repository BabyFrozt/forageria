import { DROPS, ITEMS } from './items.js';

let _id = 1;

export class Slime {
  constructor(x, y, tier = 1) {
    this.id = _id++;
    this.x = x; this.y = y;
    this.r = 14;
    this.hp = 4 * tier; this.maxHp = this.hp;
    this.tier = tier;
    this.speed = 55 + tier * 8;
    this.hopT = Math.random() * 1.5;
    this.vx = 0; this.vy = 0;
    this.atkCd = 0;
    this.hurt = 0;
    this.dead = false;
  }
  update(dt, player) {
    this.hopT -= dt;
    this.hurt = Math.max(0, this.hurt - dt * 4);
    this.atkCd = Math.max(0, this.atkCd - dt);
    const dx = player.x - this.x, dy = player.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < 320) {
      if (this.hopT <= 0) { this.vx = (dx / dist) * this.speed; this.vy = (dy / dist) * this.speed; this.hopT = 0.8; }
    } else if (this.hopT <= 0) {
      const a = Math.random() * 7;
      this.vx = Math.cos(a) * this.speed * 0.5; this.vy = Math.sin(a) * this.speed * 0.5;
      this.hopT = 1 + Math.random();
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.vx *= 0.9; this.vy *= 0.9;
    if (dist < this.r + player.r + 4 && this.atkCd <= 0) {
      this.atkCd = 1;
      return 6 + this.tier * 2;
    }
    return 0;
  }
  damage(n) { this.hp -= n; this.hurt = 0.3; if (this.hp <= 0) this.dead = true; }
}

// Boss: giant golden slime, spawns every 5 minutes or at player level 5.
export class KingSlime extends Slime {
  constructor(x, y) {
    super(x, y, 4);
    this.hp = 150; this.maxHp = 150;
    this.speed = 38;
    this.isKing = true;
    this.r = 42;
    this.atkCd = 0;
  }
  update(dt, player) {
    this.hopT -= dt;
    this.hurt = Math.max(0, this.hurt - dt * 4);
    this.atkCd = Math.max(0, this.atkCd - dt);
    const dx = player.x - this.x, dy = player.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    // King always chases relentlessly
    if (this.hopT <= 0) {
      if (dist < 700) {
        this.vx = (dx / dist) * this.speed;
        this.vy = (dy / dist) * this.speed;
      } else {
        const a = Math.random() * 7;
        this.vx = Math.cos(a) * this.speed * 0.4;
        this.vy = Math.sin(a) * this.speed * 0.4;
      }
      this.hopT = 1.2;
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.vx *= 0.88; this.vy *= 0.88;
    if (dist < this.r + player.r + 4 && this.atkCd <= 0) {
      this.atkCd = 1.5;
      return 14;
    }
    return 0;
  }
}

export class Drop {
  constructor(x, y, item) {
    this.x = x + (Math.random() - 0.5) * 24;
    this.y = y + (Math.random() - 0.5) * 24;
    this.item = item;
    this.born = performance.now();
    this.bob = Math.random() * 7;
    this.picked = false;
  }
}

export function rollDrops(type) {
  const out = [];
  for (const d of DROPS[type] || []) {
    const n = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
    for (let i = 0; i < n; i++) out.push(d.item);
  }
  return out;
}
