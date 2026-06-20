import { ValueNoise, mulberry32 } from './noise.js';

export const TILE = 64;
export const W = 140;          // world width in tiles
export const H = 140;          // world height in tiles

export const BIOME = { WATER: 0, SAND: 1, GRASS: 2, FOREST: 3 };

// Resource template: hp & whether a tool helps.
const RES = {
  tree:   { sprite: 'tree',   hp: 4, w: 56, h: 80, tool: 'axe',     solid: true },
  rock:   { sprite: 'rock',   hp: 5, w: 56, h: 56, tool: 'pickaxe', solid: true },
  copper: { sprite: 'copper', hp: 6, w: 56, h: 56, tool: 'pickaxe', solid: true },
  iron:   { sprite: 'iron',   hp: 8, w: 56, h: 56, tool: 'pickaxe', solid: true },
  bush:   { sprite: 'bush',   hp: 2, w: 48, h: 44, tool: null,      solid: false },
};

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.height = new ValueNoise(this.seed);
    this.moist = new ValueNoise(this.seed ^ 0x9e3779b9);
    this.tiles = new Int8Array(W * H);
    this.resources = new Map(); // id -> resource entity
    this.farms = new Map();    // key -> { tx, ty, plantedAt }
    this._generate();
  }

  _generate() {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        this.tiles[y * W + x] = this._biomeAt(x, y);
      }
    }
    // place resources deterministically
    for (let y = 2; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        const b = this.tiles[y * W + x];
        if (b === BIOME.WATER || b === BIOME.SAND) {
          if (b === BIOME.SAND) this._maybeRock(x, y, 0.04);
          continue;
        }
        const r = mulberry32((x * 73856093) ^ (y * 19349663) ^ this.seed)();
        if (b === BIOME.FOREST) {
          if (r < 0.18) this._add('tree', x, y);
          else if (r < 0.24) this._add('bush', x, y);
          else if (r < 0.26) this._add('rock', x, y);
        } else { // grass
          if (r < 0.05) this._add('tree', x, y);
          else if (r < 0.09) this._add('bush', x, y);
          else if (r < 0.13) this._add('rock', x, y);
          else if (r < 0.15) this._add('copper', x, y);
          else if (r < 0.158) this._add('iron', x, y);
        }
      }
    }
  }

  _maybeRock(x, y, chance) {
    const r = mulberry32((x * 12345) ^ (y * 6789) ^ this.seed)();
    if (r < chance) this._add('rock', x, y);
  }

  _biomeAt(x, y) {
    // island falloff so the world is bounded by water
    const nx = x / W - 0.5, ny = y / H - 0.5;
    const dist = Math.sqrt(nx * nx + ny * ny) * 2;
    let h = this.height.fbm(x, y, 4, 0.06) - dist * 0.6;
    if (h < -0.05) return BIOME.WATER;
    if (h < 0.02) return BIOME.SAND;
    const m = this.moist.fbm(x, y, 3, 0.05);
    return m > 0.58 ? BIOME.FOREST : BIOME.GRASS;
  }

  _add(type, tx, ty) {
    const t = RES[type];
    const id = `${tx}_${ty}`;
    const jx = (mulberry32(tx ^ (ty << 8))() - 0.5) * 20;
    const jy = (mulberry32(ty ^ (tx << 8))() - 0.5) * 20;
    this.resources.set(id, {
      id, type, sprite: t.sprite,
      x: tx * TILE + TILE / 2 + jx,
      y: ty * TILE + TILE / 2 + jy,
      w: t.w, h: t.h, maxHp: t.hp, hp: t.hp,
      tool: t.tool, solid: t.solid,
      depleted: false, respawnAt: 0, shake: 0,
    });
  }

  plantFarm(tx, ty) {
    const key = `f_${tx}_${ty}`;
    this.farms.set(key, { tx, ty, plantedAt: Date.now() });
    return key;
  }
  isFarmGrown(key, now) {
    const f = this.farms.get(key);
    return f && (now - f.plantedAt) >= 45000;
  }
  harvestFarm(key) { this.farms.delete(key); }
  nearWater(px, py) {
    const cx = Math.floor(px / TILE), cy = Math.floor(py / TILE);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        if (this.biomeAtPx((cx + dx) * TILE + TILE / 2, (cy + dy) * TILE + TILE / 2) === BIOME.WATER) return true;
    return false;
  }

  biomeAtPx(px, py) {
    const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return BIOME.WATER;
    return this.tiles[ty * W + tx];
  }

  isWater(px, py) { return this.biomeAtPx(px, py) === BIOME.WATER; }

  update(dt, now) {
    for (const r of this.resources.values()) {
      if (r.shake > 0) r.shake = Math.max(0, r.shake - dt * 6);
      if (r.depleted && now >= r.respawnAt) {
        r.depleted = false; r.hp = r.maxHp;
      }
    }
  }

  // serialize only depleted resources (everything else regenerates from seed)
  saveResources() {
    const out = [];
    for (const r of this.resources.values()) {
      if (r.depleted) out.push([r.id, r.respawnAt - Date.now()]);
    }
    return out;
  }

  loadResources(list, now) {
    if (!Array.isArray(list)) return;
    for (const [id, remain] of list) {
      const r = this.resources.get(id);
      if (r) { r.depleted = true; r.hp = 0; r.respawnAt = now + Math.max(0, remain); }
    }
  }
}
