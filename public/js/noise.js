// Deterministic value-noise for world generation. Seeded so the same world
// regenerates identically on reload (the seed is part of the save state).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ValueNoise {
  constructor(seed) {
    this.seed = seed >>> 0;
  }
  // hash a grid cell to [0,1)
  _h(x, y) {
    let h = (x * 374761393 + y * 668265263 + this.seed * 2654435761) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  _smooth(t) { return t * t * (3 - 2 * t); }
  // smooth 2D noise at (x,y)
  at(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = this._smooth(x - x0), fy = this._smooth(y - y0);
    const v00 = this._h(x0, y0),     v10 = this._h(x0 + 1, y0);
    const v01 = this._h(x0, y0 + 1), v11 = this._h(x0 + 1, y0 + 1);
    const a = v00 + (v10 - v00) * fx;
    const b = v01 + (v11 - v01) * fx;
    return a + (b - a) * fy;
  }
  // fractal brownian motion — layered noise for richer terrain
  fbm(x, y, octaves = 4, scale = 1) {
    let amp = 1, freq = scale, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.at(x * freq, y * freq);
      norm += amp;
      amp *= 0.5; freq *= 2;
    }
    return sum / norm;
  }
}
