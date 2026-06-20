// Procedural asset generator.
// Every sprite/tile is drawn here following the STYLE FORMULA:
//   flat vector cartoon, rounded chunky shapes, thick warm dark-brown outlines,
//   emerald grass + earthy soil, hero in warm orange-cream, pickups golden-yellow glow.
//
// DROP-IN OVERRIDE: if a PNG exists at /assets/sprites/<key>.png (or
// /assets/tiles/<key>.png), it transparently replaces the procedural art.
// This is where Higgsfield-generated sprites slot in once credits are available.

export const OUTLINE = '#3a2a1e';
const cache = {};

function make(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  return { c, ctx };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function blob(ctx, cx, cy, r, fill, outline = OUTLINE, lw = 4) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) { ctx.lineWidth = lw; ctx.strokeStyle = outline; ctx.stroke(); }
}

function grad(ctx, x0, y0, x1, y1, a, b) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a); g.addColorStop(1, b);
  return g;
}

// ---------------------------------------------------------------- sprites
const DRAW = {
  player(s = 64) {
    const { c, ctx } = make(s);
    const cx = s / 2;
    // soft contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(cx, s * 0.86, s * 0.26, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
    // backpack
    blob(ctx, cx, s * 0.6, s * 0.27, grad(ctx, 0, s * 0.3, 0, s * 0.9, '#8a5a3a', '#6e4630'));
    // body (orange-cream)
    blob(ctx, cx, s * 0.55, s * 0.24, grad(ctx, cx - 12, s * 0.35, cx + 12, s * 0.75, '#ff9d52', '#e9742f'));
    // head
    blob(ctx, cx, s * 0.34, s * 0.18, grad(ctx, cx - 8, s * 0.22, cx + 8, s * 0.46, '#ffe2c2', '#f3c79a'));
    // hair tuft
    ctx.fillStyle = '#6e4630';
    ctx.beginPath(); ctx.arc(cx, s * 0.27, s * 0.16, Math.PI, 0); ctx.fill();
    // eyes
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(cx - 5, s * 0.35, 2.4, 0, 7); ctx.arc(cx + 5, s * 0.35, 2.4, 0, 7); ctx.fill();
    return c;
  },

  tree(s = 96) {
    const { c, ctx } = make(s);
    const cx = s / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(cx, s * 0.9, s * 0.28, s * 0.08, 0, 0, 7); ctx.fill();
    // trunk
    ctx.fillStyle = grad(ctx, cx - 8, 0, cx + 8, s, '#9a6a44', '#6e4630');
    rr(ctx, cx - s * 0.06, s * 0.55, s * 0.12, s * 0.32, 4); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = OUTLINE; ctx.stroke();
    // canopy — layered emerald blobs
    blob(ctx, cx, s * 0.42, s * 0.32, '#3f9d52');
    blob(ctx, cx - s * 0.18, s * 0.5, s * 0.2, '#46ab5a', null);
    blob(ctx, cx + s * 0.18, s * 0.5, s * 0.2, '#46ab5a', null);
    blob(ctx, cx, s * 0.32, s * 0.24, grad(ctx, 0, s * 0.1, 0, s * 0.6, '#62c473', '#3f9d52'), OUTLINE, 4);
    // highlights
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(cx - 6, s * 0.26, 8, 0, 7); ctx.fill();
    return c;
  },

  rock(s = 80) {
    const { c, ctx } = make(s);
    const cx = s / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(cx, s * 0.82, s * 0.32, s * 0.1, 0, 0, 7); ctx.fill();
    ctx.fillStyle = grad(ctx, 0, s * 0.2, 0, s * 0.8, '#aab2bb', '#7c858f');
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.34, s * 0.7);
    ctx.lineTo(cx - s * 0.28, s * 0.4);
    ctx.lineTo(cx - s * 0.05, s * 0.26);
    ctx.lineTo(cx + s * 0.24, s * 0.34);
    ctx.lineTo(cx + s * 0.34, s * 0.66);
    ctx.lineTo(cx + s * 0.16, s * 0.78);
    ctx.lineTo(cx - s * 0.18, s * 0.78);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.moveTo(cx - s * 0.05, s * 0.28); ctx.lineTo(cx + s * 0.12, s * 0.34);
    ctx.lineTo(cx, s * 0.5); ctx.closePath(); ctx.fill();
    return c;
  },

  _oreRock(s, gem) {
    const c = DRAW.rock(s);
    const ctx = c.getContext('2d');
    const cx = s / 2;
    for (const [dx, dy, r] of [[-0.12, 0.5, 5], [0.14, 0.44, 6], [0.02, 0.62, 4]]) {
      blob(ctx, cx + dx * s, dy * s, r, gem, OUTLINE, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(cx + dx * s - 1.5, dy * s - 1.5, 1.6, 0, 7); ctx.fill();
    }
    return c;
  },
  copper(s = 80) { return DRAW._oreRock(s, '#e08a4f'); },
  iron(s = 80)   { return DRAW._oreRock(s, '#cdd6df'); },

  bush(s = 64) {
    const { c, ctx } = make(s);
    const cx = s / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(cx, s * 0.82, s * 0.3, s * 0.08, 0, 0, 7); ctx.fill();
    blob(ctx, cx - s * 0.16, s * 0.55, s * 0.2, '#3f9d52');
    blob(ctx, cx + s * 0.16, s * 0.55, s * 0.2, '#3f9d52');
    blob(ctx, cx, s * 0.48, s * 0.24, grad(ctx, 0, s * 0.2, 0, s * 0.8, '#5bb968', '#3f9d52'));
    for (const [dx, dy] of [[-0.12, 0.5], [0.14, 0.44], [0.0, 0.62], [-0.02, 0.4]]) {
      blob(ctx, cx + dx * s, dy * s, 4, '#e0556b', OUTLINE, 2);
    }
    return c;
  },

  slime(s = 56) {
    const { c, ctx } = make(s);
    const cx = s / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(cx, s * 0.82, s * 0.26, s * 0.07, 0, 0, 7); ctx.fill();
    ctx.fillStyle = grad(ctx, 0, s * 0.3, 0, s * 0.85, '#7fe49a', '#46c46a');
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.3, s * 0.78);
    ctx.quadraticCurveTo(cx - s * 0.34, s * 0.34, cx, s * 0.3);
    ctx.quadraticCurveTo(cx + s * 0.34, s * 0.34, cx + s * 0.3, s * 0.78);
    ctx.quadraticCurveTo(cx, s * 0.7, cx - s * 0.3, s * 0.78);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath(); ctx.arc(cx - 6, s * 0.5, 3, 0, 7); ctx.arc(cx + 6, s * 0.5, 3, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.arc(cx + 7, s * 0.42, 4, 0, 7); ctx.fill();
    return c;
  },

  chest(s = 56) {
    const { c, ctx } = make(s);
    ctx.fillStyle = grad(ctx, 0, s * 0.3, 0, s, '#b07a44', '#7a5230');
    rr(ctx, s * 0.16, s * 0.4, s * 0.68, s * 0.42, 6); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#8a5a34';
    rr(ctx, s * 0.16, s * 0.3, s * 0.68, s * 0.2, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f5c542';
    rr(ctx, s * 0.45, s * 0.44, s * 0.1, s * 0.14, 2); ctx.fill(); ctx.stroke();
    return c;
  },

  furnace(s = 64) {
    const { c, ctx } = make(s);
    ctx.fillStyle = grad(ctx, 0, s * 0.2, 0, s, '#9aa3ad', '#6c747e');
    rr(ctx, s * 0.2, s * 0.2, s * 0.6, s * 0.66, 8); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = OUTLINE;
    rr(ctx, s * 0.36, s * 0.5, s * 0.28, s * 0.3, 4); ctx.fill();
    const g = ctx.createRadialGradient(s / 2, s * 0.66, 2, s / 2, s * 0.66, s * 0.16);
    g.addColorStop(0, '#ffd24a'); g.addColorStop(1, '#e0552f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(s / 2, s * 0.68, s * 0.1, s * 0.13, 0, 0, 7); ctx.fill();
    return c;
  },

  // ---- generic item icon (used by inventory) ----
  _gem(s, color, shiny = true) {
    const { c, ctx } = make(s);
    const cx = s / 2, cy = s / 2;
    blob(ctx, cx, cy, s * 0.34, grad(ctx, 0, cy - 16, 0, cy + 16, lighten(color, 30), color));
    if (shiny) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(cx - 4, cy - 5, 4, 6, -0.5, 0, 7); ctx.fill();
    }
    return c;
  },
};

function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt);
  const g = Math.min(255, ((n >> 8) & 255) + amt);
  const b = Math.min(255, (n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

// ---------------------------------------------------------------- tiles
function tile(size, base, fn) {
  const { c, ctx } = make(size);
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  fn(ctx, size);
  return c;
}

const TILES = {
  grass(size = 64) {
    return tile(size, '#5bb35a', (ctx, s) => {
      const g = grad(ctx, 0, 0, 0, s, '#62c46a', '#4ea052');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(40,110,55,0.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const x = (i * 53) % s, y = (i * 97) % s;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 2, y - 5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 3, y); ctx.lineTo(x + 4, y - 6); ctx.stroke();
      }
    });
  },
  forest(size = 64) {
    return tile(size, '#3f8f4a', (ctx, s) => {
      ctx.fillStyle = grad(ctx, 0, 0, 0, s, '#469c52', '#357c42'); ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(30,80,40,0.4)';
      for (let i = 0; i < 14; i++) {
        const x = (i * 71) % s, y = (i * 41) % s;
        ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
      }
    });
  },
  sand(size = 64) {
    return tile(size, '#e6d39a', (ctx, s) => {
      ctx.fillStyle = grad(ctx, 0, 0, 0, s, '#efdfa6', '#dcc684'); ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(180,150,90,0.4)';
      for (let i = 0; i < 30; i++) {
        const x = (i * 47) % s, y = (i * 89) % s;
        ctx.fillRect(x, y, 2, 2);
      }
    });
  },
  dirt(size = 64) {
    return tile(size, '#8a6a44', (ctx, s) => {
      ctx.fillStyle = grad(ctx, 0, 0, 0, s, '#97744d', '#7a5c3a'); ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(60,40,25,0.4)';
      for (let i = 0; i < 18; i++) {
        const x = (i * 61) % s, y = (i * 37) % s;
        ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
      }
    });
  },
  water(size = 64) {
    return tile(size, '#4fb3c4', (ctx, s) => {
      ctx.fillStyle = grad(ctx, 0, 0, 0, s, '#5fc6d4', '#3f9fb6'); ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const y = (i * 13 + 6) % s;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= s; x += 8) ctx.lineTo(x, y + Math.sin((x + i * 9) * 0.3) * 2);
        ctx.stroke();
      }
    });
  },
};

// ---------------------------------------------------------------- registry
const ITEM_ICONS = {
  wood: ['#a9744f'], stone: ['#9aa3ad'], copper: ['#d08a4f'], iron: ['#b8c0c8'],
  fiber: ['#7fb84f'], berry: ['#e0556b'], jelly: ['#67d089'], coin: ['#f5c542'],
  plank: ['#c79a6b'], brick: ['#c2c9d1'], copper_bar: ['#e09a5f'], iron_bar: ['#cdd6df'],
  pickaxe: ['#c9a36b'], axe: ['#c9a36b'], sword: ['#dfe6ee'], bread: ['#e0b25f'], torch: ['#f7b14a'],
  fish: ['#5ba8d0'],
};

export const Assets = {
  sprites: {},
  tiles: {},

  async build() {
    for (const k of ['player', 'tree', 'rock', 'copper', 'iron', 'bush', 'slime', 'chest', 'furnace']) {
      this.sprites[k] = DRAW[k]();
    }
    for (const [k, [col]] of Object.entries(ITEM_ICONS)) {
      this.sprites[k] = DRAW._gem(40, col);
    }
    for (const k of Object.keys(TILES)) {
      this.tiles[k] = TILES[k]();
    }
    await this._loadOverrides();
  },

  // Try to swap in real PNGs if present (Higgsfield drop-in). Failures are silent.
  async _loadOverrides() {
    const trySwap = (folder, key, target) =>
      new Promise((res) => {
        const img = new Image();
        img.onload = () => { target[key] = img; res(true); };
        img.onerror = () => res(false);
        img.src = `/assets/${folder}/${key}.png`;
      });
    const jobs = [];
    for (const k of Object.keys(this.sprites)) jobs.push(trySwap('sprites', k, this.sprites));
    for (const k of Object.keys(this.tiles)) jobs.push(trySwap('tiles', k, this.tiles));
    await Promise.all(jobs);
  },

  sprite(k) { return this.sprites[k]; },
  tile(k) { return this.tiles[k]; },
};
