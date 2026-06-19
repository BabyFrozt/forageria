import { Assets } from './assets.js';
import { World, TILE, W, H, BIOME } from './world.js';
import { Player } from './player.js';
import { Inventory } from './inventory.js';
import { Input } from './input.js';
import { Slime, Drop, rollDrops } from './entities.js';
import { ITEMS } from './items.js';

const RESPAWN_MS = 35000;
const DAY_LEN = 120; // seconds for a full day/night cycle

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;
    this.input = new Input(canvas);
    this.cam = { x: 0, y: 0 };
    this.drops = [];
    this.slimes = [];
    this.particles = [];
    this.time = 0;        // world clock (s)
    this.lastSpawn = 0;
    this.running = false;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this._resize();
    addEventListener('resize', () => this._resize());
  }

  _resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.canvas.width = w * this.dpr;
    this.canvas.height = h * this.dpr;
    this.vw = w; this.vh = h;
  }

  async init(saveState) {
    await Assets.build();
    const seed = (saveState && saveState.seed) || (Math.random() * 1e9) | 0;
    this.world = new World(seed);
    this.seed = seed;
    this.inv = new Inventory();
    // spawn player on first grass tile near center
    let sx = (W / 2) | 0, sy = (H / 2) | 0;
    for (let r = 0; r < 40 && this.world.tiles[sy * W + sx] < BIOME.GRASS; r++) {
      sx = (W / 2 + (Math.random() - 0.5) * 30) | 0;
      sy = (H / 2 + (Math.random() - 0.5) * 30) | 0;
    }
    this.player = new Player(sx * TILE, sy * TILE);

    if (saveState) {
      this.player.load(saveState.player);
      this.inv.load(saveState.inventory);
      this.time = saveState.time || 0;
      this.world.loadResources(saveState.resources, Date.now());
    }
    this.ui.refresh(this);
  }

  start() { if (this.running) return; this.running = true; this.last = performance.now(); requestAnimationFrame((t) => this._frame(t)); }
  stop() { this.running = false; }

  _frame(t) {
    if (!this.running) return;
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.update(dt);
    this.render();
    this.input.endFrame();
    requestAnimationFrame((tt) => this._frame(tt));
  }

  // ----------------------------------------------------------- update
  update(dt) {
    if (this.ui.modalOpen) { this._updateClock(dt); return; }
    const p = this.player;
    this.time += dt;
    const ax = this.input.axis();
    p.moving = ax.len > 0;
    if (p.moving) { p.dir = { x: ax.x, y: ax.y }; if (ax.x !== 0) p.facing = Math.sign(ax.x); }

    // movement with simple collision against solid resources & water
    const nx = p.x + ax.x * p.speed * dt;
    const ny = p.y + ax.y * p.speed * dt;
    if (!this._blocked(nx, p.y)) p.x = nx;
    if (!this._blocked(p.x, ny)) p.y = ny;
    p.x = Math.max(TILE, Math.min((W - 1) * TILE, p.x));
    p.y = Math.max(TILE, Math.min((H - 1) * TILE, p.y));

    p.swing = Math.max(0, p.swing - dt * 5);
    p.hurt = Math.max(0, p.hurt - dt);
    p.energy = Math.min(p.maxEnergy, p.energy + dt * 4);

    // action: harvest / attack (Space or left click)
    if (this.input.justPressed('Space') || this.input.mouse.clicked) this._action();

    // hotkeys: inventory(I/Tab), craft(C)
    if (this.input.justPressed('KeyC')) this.ui.toggle('craft', this);
    if (this.input.justPressed('KeyI') || this.input.justPressed('Tab')) this.ui.toggle('inv', this);
    if (this.input.justPressed('Digit1')) this.ui.eatBread(this);

    this.world.update(dt, Date.now());
    this._updateClock(dt);
    this._updateSlimes(dt);
    this._updateDrops(dt);
    this._updateParticles(dt);
    this._spawnSlimes();

    if (p.hp <= 0) this._die();

    // camera follows player (smooth)
    this.cam.x += ((p.x - this.vw / 2) - this.cam.x) * Math.min(1, dt * 8);
    this.cam.y += ((p.y - this.vh / 2) - this.cam.y) * Math.min(1, dt * 8);

    this.ui.refreshLight(this);
  }

  _updateClock() { /* day length handled via this.time */ }

  dayPhase() {
    const t = (this.time % DAY_LEN) / DAY_LEN; // 0..1
    return t;
  }
  isNight() { const t = this.dayPhase(); return t > 0.55 && t < 0.92; }

  _blocked(x, y) {
    if (this.world.isWater(x, y)) return true;
    for (const r of this.world.resources.values()) {
      if (r.depleted || !r.solid) continue;
      const dx = x - r.x, dy = y - (r.y + r.h * 0.2);
      if (Math.abs(dx) < r.w * 0.32 && Math.abs(dy) < r.h * 0.22) return true;
    }
    return false;
  }

  _nearestResource(range) {
    const p = this.player; let best = null, bd = range * range;
    for (const r of this.world.resources.values()) {
      if (r.depleted) continue;
      const d = (r.x - p.x) ** 2 + (r.y - p.y - 10) ** 2;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }
  _nearestSlime(range) {
    const p = this.player; let best = null, bd = range * range;
    for (const s of this.slimes) {
      const d = (s.x - p.x) ** 2 + (s.y - p.y) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  _action() {
    const p = this.player;
    p.swing = 1;
    // prioritize an adjacent slime, else a resource
    const s = this._nearestSlime(70);
    if (s) {
      s.damage(this.inv.weaponPower() + 1);
      this._spark(s.x, s.y, '#cdeccf');
      if (s.dead) { this._onSlimeDeath(s); }
      return;
    }
    const r = this._nearestResource(78);
    if (r) {
      const power = r.tool ? this.inv.toolPower(r.tool) : 1;
      r.hp -= power; r.shake = 1;
      this._spark(r.x, r.y - r.h * 0.3, '#fff2c4');
      if (r.hp <= 0) this._harvest(r);
    }
  }

  _harvest(r) {
    r.depleted = true; r.respawnAt = Date.now() + RESPAWN_MS;
    for (const item of rollDrops(r.type)) this.drops.push(new Drop(r.x, r.y - 10, item));
    this.player.xpFor(r.maxHp);
    this.ui.refresh(this);
  }

  _onSlimeDeath(s) {
    s.dead = true;
    this.slimes = this.slimes.filter((x) => x !== s);
    for (const item of rollDrops('slime')) this.drops.push(new Drop(s.x, s.y, item));
    this.player.xpFor(8 * s.tier);
    this.ui.refresh(this);
  }

  _updateSlimes(dt) {
    for (const s of this.slimes) {
      const dmg = s.update(dt, this.player);
      if (dmg > 0) { this.player.damage(dmg); this._spark(this.player.x, this.player.y, '#ff8a8a'); }
      // keep slimes out of water
      if (this.world.isWater(s.x, s.y)) { s.x -= s.vx * dt * 2; s.y -= s.vy * dt * 2; }
    }
  }

  _spawnSlimes() {
    const cap = this.isNight() ? 14 : 6;
    if (this.slimes.length >= cap) return;
    if (this.time - this.lastSpawn < (this.isNight() ? 1.5 : 4)) return;
    this.lastSpawn = this.time;
    const p = this.player;
    const a = Math.random() * 7, d = 380 + Math.random() * 160;
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (x < TILE || y < TILE || x > W * TILE || y > H * TILE) return;
    if (this.world.isWater(x, y)) return;
    const tier = this.isNight() ? 1 + (Math.random() < 0.4 ? 1 : 0) : 1;
    this.slimes.push(new Slime(x, y, tier));
  }

  _updateDrops(dt) {
    const p = this.player;
    for (const d of this.drops) {
      if (d.picked) continue;
      const dist = Math.hypot(d.x - p.x, d.y - p.y);
      if (dist < 90) { // magnet
        d.x += (p.x - d.x) * Math.min(1, dt * 6);
        d.y += (p.y - d.y) * Math.min(1, dt * 6);
      }
      if (dist < 22) { d.picked = true; this.inv.add(d.item, 1); this.ui.refresh(this); this.ui.toast('+1 ' + ITEMS[d.item].name); }
    }
    this.drops = this.drops.filter((d) => !d.picked);
  }

  _spark(x, y, color) {
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * 7, sp = 40 + Math.random() * 80;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.5, color });
    }
  }
  _updateParticles(dt) {
    for (const pt of this.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 200 * dt; pt.life -= dt; }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  _die() {
    this.running = false;
    this.ui.gameOver(this);
  }

  // ----------------------------------------------------------- render
  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.vw, this.vh);

    const camX = Math.round(this.cam.x), camY = Math.round(this.cam.y);
    // draw tiles in view
    const tx0 = Math.max(0, Math.floor(camX / TILE));
    const ty0 = Math.max(0, Math.floor(camY / TILE));
    const tx1 = Math.min(W, Math.ceil((camX + this.vw) / TILE));
    const ty1 = Math.min(H, Math.ceil((camY + this.vh) / TILE));
    const tnames = ['water', 'sand', 'grass', 'forest'];
    for (let ty = ty0; ty < ty1; ty++) {
      for (let tx = tx0; tx < tx1; tx++) {
        const b = this.world.tiles[ty * W + tx];
        const img = Assets.tile(tnames[b]);
        ctx.drawImage(img, tx * TILE - camX, ty * TILE - camY, TILE, TILE);
      }
    }

    // gather drawables (resources, drops, slimes, player) and y-sort
    const draws = [];
    for (const r of this.world.resources.values()) {
      if (r.depleted) continue;
      if (r.x < camX - 80 || r.x > camX + this.vw + 80 || r.y < camY - 100 || r.y > camY + this.vh + 100) continue;
      draws.push({ y: r.y, kind: 'res', o: r });
    }
    for (const d of this.drops) draws.push({ y: d.y, kind: 'drop', o: d });
    for (const s of this.slimes) draws.push({ y: s.y, kind: 'slime', o: s });
    draws.push({ y: this.player.y, kind: 'player', o: this.player });
    draws.sort((a, b) => a.y - b.y);

    for (const d of draws) {
      if (d.kind === 'res') this._drawRes(ctx, d.o, camX, camY);
      else if (d.kind === 'drop') this._drawDrop(ctx, d.o, camX, camY);
      else if (d.kind === 'slime') this._drawSlime(ctx, d.o, camX, camY);
      else this._drawPlayer(ctx, camX, camY);
    }

    // particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life * 2);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - camX - 2, pt.y - camY - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    this._drawNightOverlay(ctx);
    this._drawTargetHint(ctx, camX, camY);
    ctx.restore();
  }

  _drawRes(ctx, r, camX, camY) {
    const img = Assets.sprite(r.sprite);
    const sh = r.shake > 0 ? Math.sin(r.shake * 30) * 3 * r.shake : 0;
    const w = r.w * 1.6, h = r.h * 1.6;
    ctx.drawImage(img, r.x - camX - w / 2 + sh, r.y - camY - h * 0.78, w, h);
    if (r.hp < r.maxHp && !r.depleted) this._bar(ctx, r.x - camX, r.y - camY - h * 0.82, r.hp / r.maxHp, '#7fd06a');
  }
  _drawDrop(ctx, d, camX, camY) {
    const img = Assets.sprite(ITEMS[d.item].icon);
    const bob = Math.sin(performance.now() / 200 + d.bob) * 3;
    ctx.save();
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(d.x - camX, d.y - camY + 6, 9, 4, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.drawImage(img, d.x - camX - 12, d.y - camY - 12 + bob, 24, 24);
    ctx.restore();
  }
  _drawSlime(ctx, s, camX, camY) {
    const img = Assets.sprite('slime');
    const hop = Math.abs(Math.sin(performance.now() / 160 + s.id)) * 4;
    const sz = 44 + s.tier * 8;
    if (s.hurt > 0) { ctx.save(); ctx.globalAlpha = 0.8; }
    ctx.drawImage(img, s.x - camX - sz / 2, s.y - camY - sz * 0.7 - hop, sz, sz);
    if (s.hurt > 0) ctx.restore();
    if (s.hp < s.maxHp) this._bar(ctx, s.x - camX, s.y - camY - sz * 0.7 - hop, s.hp / s.maxHp, '#ff7a7a');
  }
  _drawPlayer(ctx, camX, camY) {
    const p = this.player;
    const img = Assets.sprite('player');
    const bob = p.moving ? Math.sin(performance.now() / 110) * 2 : 0;
    const sw = p.swing > 0 ? Math.sin((1 - p.swing) * Math.PI) * 0.5 : 0;
    const sz = 70;
    ctx.save();
    ctx.translate(p.x - camX, p.y - camY - 6 + bob);
    if (p.facing < 0) ctx.scale(-1, 1);
    ctx.rotate(sw * 0.25);
    if (p.hurt > 0 && Math.floor(p.hurt * 20) % 2) ctx.globalAlpha = 0.5;
    ctx.drawImage(img, -sz / 2, -sz * 0.72, sz, sz);
    ctx.restore();
  }
  _bar(ctx, x, y, frac, color) {
    const w = 34;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - w / 2, y, w, 5);
    ctx.fillStyle = color; ctx.fillRect(x - w / 2 + 1, y + 1, (w - 2) * frac, 3);
  }

  _drawTargetHint(ctx, camX, camY) {
    const r = this._nearestResource(78) || this._nearestSlime(70);
    if (!r) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(r.x - camX, r.y - camY - 8, 26, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawNightOverlay(ctx) {
    const t = this.dayPhase();
    // darkness 0 at day, up to ~0.6 deep night
    let dark = 0, tint = '0,10,40';
    if (t > 0.5) dark = Math.min(0.62, (t - 0.5) / 0.25 * 0.62);
    if (t > 0.75) dark = Math.max(0, 0.62 - (t - 0.75) / 0.25 * 0.62);
    if (dark <= 0.01) return;
    ctx.save();
    ctx.fillStyle = `rgba(${tint},${dark})`;
    ctx.fillRect(0, 0, this.vw, this.vh);
    // torch light around player if equipped
    if (this.inv.count('torch') > 0 || true) {
      const px = this.player.x - this.cam.x, py = this.player.y - this.cam.y;
      const g = ctx.createRadialGradient(px, py, 20, px, py, 220);
      g.addColorStop(0, 'rgba(255,220,150,0.55)');
      g.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, 220, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  // ----------------------------------------------------------- save
  serialize() {
    return {
      seed: this.seed,
      time: this.time,
      player: this.player.save(),
      inventory: this.inv.save(),
      resources: this.world.saveResources(),
      score: this.player.score,
      level: this.player.level,
    };
  }
}
