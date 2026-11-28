// Generador pseudoaleatorio reproducible (mulberry32) y utilidades estadísticas.
// Todas las variables estocásticas del modelo pasan por aquí; la semilla garantiza
// que una corrida se pueda repetir bit a bit.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    let x = (p | 0) >>> 0;
    for (let i = 0; i < 4; i++) {
      h ^= (x >> (i * 8)) & 255;
      h = Math.imul(h, 16777619) >>> 0;
    }
  }
  return h >>> 0;
}

export class RNG {
  constructor(seed = 1) {
    this.seed = seed >>> 0;
    this._next = mulberry32(this.seed);
    this._spare = null;
  }

  uniform(a = 0, b = 1) {
    return a + (b - a) * this._next();
  }

  normal(mean = 0, sigma = 1) {
    if (this._spare !== null) {
      const s = this._spare;
      this._spare = null;
      return mean + sigma * s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = this._next();
    while (v === 0) v = this._next();
    const mag = Math.sqrt(-2 * Math.log(u));
    this._spare = mag * Math.sin(2 * Math.PI * v);
    return mean + sigma * mag * Math.cos(2 * Math.PI * v);
  }

  clampNormal(mean, sigma, min, max) {
    for (let i = 0; i < 8; i++) {
      const x = this.normal(mean, sigma);
      if (x >= min && x <= max) return x;
    }
    return Math.min(max, Math.max(min, mean));
  }

  exponential(lambda) {
    return -Math.log(1 - this._next()) / lambda;
  }

  poisson(lambda) {
    if (lambda <= 0) return 0;
    if (lambda > 30) return Math.max(0, Math.round(this.normal(lambda, Math.sqrt(lambda))));
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= this._next();
    } while (p > L);
    return k - 1;
  }

  weibull(k, lambda) {
    return lambda * Math.pow(-Math.log(1 - this._next()), 1 / k);
  }

  pick(array) {
    return array[Math.floor(this._next() * array.length)];
  }

  chance(p) {
    return this._next() < p;
  }
}
