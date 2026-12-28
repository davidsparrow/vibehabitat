// What makes everything in the garden its own: seeded traits, a clock each, springs, and the wind.
//
// Nothing here moves on a shared beat. A thing hears that the garden stirs, stops or gets rained on
// after its own delay, moves at its own rate, and settles in its own time. That is the look.

/** A small seeded generator with the few shapes the garden needs. */
export function dice(seed) {
  let s = (Math.floor(Math.abs(seed)) % 2147483646) + 1;
  const r = () => ((s = (s * 48271) % 2147483647), (s - 1) / 2147483646);
  r(), r();
  r.range = (a, b) => a + (b - a) * r();
  r.int = (n) => Math.floor(r() * n);
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.chance = (p) => r() < p;
  r.sign = () => (r() < 0.5 ? -1 : 1);
  /** Around 1, mostly within `spread`. */
  r.about = (spread) => 1 + (r() + r() + r() - 1.5) * (spread / 1.1);
  return r;
}

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
export const span = (x, a, b) => smooth((x - a) / (b - a));
/** Up over [a, b], held, down over [c, d]. */
export const hump = (x, a, b, c, d) => span(x, a, b) * (1 - span(x, c, d));
export const toward = (x, to, rate, dt) => x + (to - x) * (1 - Math.exp(-rate * dt));
export const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * How awake one thing is, 0 to 1. The garden stirs and stops as a whole, but each thing notices
 * after its own delay and takes its own time over it. Always settled within about three seconds.
 */
export class Mood {
  constructor(r, slow = 1) {
    this.wakes = r.range(0.05, 2.2) * slow;
    this.rests = r.range(0, 1.1) * slow;
    this.rate = r.range(1.6, 4.5);
    this.level = 0;
    this.heard = false;
    this.wait = 0;
  }
  update(dt, stir) {
    if (stir !== this.heard) {
      this.heard = stir;
      this.wait = stir ? this.wakes : this.rests;
    }
    if (this.wait > 0) this.wait -= dt;
    else this.level = toward(this.level, this.heard ? 1 : 0, this.rate, dt);
    if (!this.heard && this.level < 0.004) this.level = 0;
    return this.level;
  }
}

/** A stem: pushed sideways it swings back at its own pitch, and overshoots. */
export class Stem {
  constructor(r, stiff = 1) {
    this.k = (r.range(1.5, 3.1) * Math.sqrt(stiff) * Math.PI) ** 2 * 0.5;
    this.damp = r.range(1.1, 2.6);
    this.hush = r.range(0.8, 3.2);
    this.give = r.range(0.7, 1.35) / stiff;
    this.x = this.z = this.vx = this.vz = 0;
  }
  push(x, z) {
    this.vx += x * this.give;
    this.vz += z * this.give;
  }
  /** fx, fz: the wind on it, as where it would lean if the wind held. `awake`: its mood; at rest it swings out sooner. */
  update(dt, fx, fz, awake = 1) {
    const damp = this.damp + (1 - awake) * this.hush;
    const n = dt > 0.034 ? 3 : dt > 0.017 ? 2 : 1;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vx += (this.k * (fx * this.give - this.x) - damp * this.vx) * h;
      this.vz += (this.k * (fz * this.give - this.z) - damp * this.vz) * h;
      this.x += this.vx * h;
      this.z += this.vz * h;
    }
  }
  get still() {
    return Math.abs(this.vx) + Math.abs(this.vz) + Math.abs(this.x) + Math.abs(this.z) < 0.0006;
  }
}

const N = 64;
/** Tiling smooth noise, two channels, the same numbers for the springs here and the grass on the GPU. */
export const field = (() => {
  const r = dice(77);
  const out = new Uint8Array(N * N * 4);
  const layer = (cells, amp, into) => {
    const g = Array.from({ length: cells * cells }, () => r());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x / N) * cells, v = (y / N) * cells;
      const x0 = Math.floor(u), y0 = Math.floor(v);
      const a = smooth(u - x0), b = smooth(v - y0);
      const at = (i, j) => g[((y0 + j) % cells) * cells + ((x0 + i) % cells)];
      into[y * N + x] += amp * lerp(lerp(at(0, 0), at(1, 0), a), lerp(at(0, 1), at(1, 1), a), b);
    }
  };
  for (const c of [0, 1]) {
    const f = new Float32Array(N * N);
    layer(6, 0.62, f);
    layer(13, 0.38, f);
    for (let i = 0; i < N * N; i++) out[i * 4 + c] = Math.round(clamp((f[i] - 0.22) / 0.56) * 255);
  }
  for (let i = 0; i < N * N; i++) out[i * 4 + 3] = 255;
  return { size: N, data: out };
})();

function sample(u, v, c) {
  u = (u - Math.floor(u)) * N;
  v = (v - Math.floor(v)) * N;
  const x = Math.floor(u), y = Math.floor(v);
  const at = (i, j) => field.data[(((y + j) % N) * N + ((x + i) % N)) * 4 + c];
  return lerp(lerp(at(0, 0), at(1, 0), u - x), lerp(at(0, 1), at(1, 1), u - x), v - y) / 255;
}

/** Gusts that roll across the garden, so what stands apart is never pushed at once. */
export class Wind {
  constructor() {
    this.t = 0;
    this.power = 0;
  }
  update(dt, power) {
    this.power = toward(this.power, power, power > this.power ? 0.5 : 0.9, dt);
    if (this.power < 0.004 && !power) this.power = 0;
    this.t += dt * (0.35 + 0.65 * this.power) * (this.power > 0 ? 1 : 0);
  }
  /** The push at a place: mostly toward +x, veering, in [0, about 1]. */
  at(x, z, out) {
    const g = sample(x * 0.055 - this.t * 0.062, z * 0.055 - this.t * 0.021, 0);
    const w = sample(x * 0.031 + 0.4 - this.t * 0.017, z * 0.031 - this.t * 0.012, 1) - 0.5;
    const k = g * g * 1.25 * this.power;
    out.x = k;
    out.z = k * w * 1.7;
    out.k = k;
    return out;
  }
}

/** A small draught of one thing's own, so that even what hangs from the same bough parts company. */
export class Draught {
  constructor(r, size = 1) {
    Object.assign(this, { t: r.range(0, 50), a: r.range(0.55, 1.5), b: r.range(1.7, 3.4), size: size * r.range(0.6, 1.3) });
  }
  update(dt, power, out) {
    this.t += dt * power;
    const k = this.size * power;
    out.x = k * (Math.sin(this.t * this.a) + 0.6 * Math.sin(this.t * this.b + this.a * 9));
    out.z = k * (Math.cos(this.t * this.a * 0.83 + 2) + 0.6 * Math.sin(this.t * this.b * 0.77));
    return out;
  }
}
