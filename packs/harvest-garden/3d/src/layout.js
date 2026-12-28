// Where everything stands, and how to walk between it. One unit is about a gardener's height.
// x runs right, z runs toward the viewer, the lawn is y = 0.
import { clamp, dice } from './life.js';

export const SLAB = { x0: -11.8, x1: 11.8, z0: -9, z1: 7.4, r: 1.3 };
export const WALL_Z = -6.6;
export const WALL_X = 11.1;
export const TREE = { x: 0, z: -1.5 };
export const GATE = { x: 5.4, z: WALL_Z };
export const SHED = { x: -4.4, z: -5.55, w: 2.5, d: 1.7 };
export const BENCH = { x: -3.05, z: -2.55, a: 0.22 };
export const CART = { x: 0.75, z: 1.2, a: 0.1 };
export const SHELF = { x: -8.75, z: -6.42 };
export const BATH = { x: 9.5, z: 4.75 };
export const HIVES = [{ x: 9.75, z: -5.35, a: -0.35, s: 1 }, { x: 10.35, z: -4.05, a: -0.8, s: 0.86 }];
export const CAT = { x: 8.1, z: WALL_Z, y: 1.835 };

export const BEDS = [-105, -63, -21, 21, 63, 105].map((deg, i) => {
  const a = (deg * Math.PI) / 180;
  // Set out by eye, not by compass.
  const j = [[0.1, 0.06, 0.04], [-0.12, 0.1, -0.05], [0.05, -0.08, 0.05], [-0.06, 0.1, -0.03], [0.14, -0.05, 0.06], [-0.08, -0.04, -0.04]][i];
  return { x: 8.05 * Math.sin(a) + j[0], z: TREE.z + 6.1 * Math.cos(a) + j[1], a: a + j[2], w: 3.4, d: 1.8 };
});

/** From a bed's own ground (u along it, v out from the tree) to the garden's. */
export function onBed(b, u, v, out = {}) {
  const c = Math.cos(b.a), s = Math.sin(b.a);
  out.x = b.x + u * c + v * s;
  out.z = b.z - u * s + v * c;
  return out;
}
export function inBed(x, z, pad = 0) {
  return BEDS.findIndex((b) => {
    const dx = x - b.x, dz = z - b.z;
    const c = Math.cos(b.a), s = Math.sin(b.a);
    return Math.abs(dx * c - dz * s) < b.w / 2 + pad && Math.abs(dx * s + dz * c) < b.d / 2 + pad;
  });
}

/** Where a gardener can stand to work a bed, best first: behind it, where the viewer sees the face, then round it. */
export const SPOTS = BEDS.map((b, i) => {
  const at = (u, v, face) => ({ ...onBed(b, u, v), a: b.a + face, u, v });
  const inner = [-1.05, 0.05, 1.1].map((u) => at(u, -1.2, 0));
  const outer = [0.6, -0.7].map((u) => at(u, 1.22, Math.PI));
  const ends = [at(-2.02, 0.15, Math.PI / 2), at(2.02, -0.1, -Math.PI / 2)];
  return i === 2 || i === 3 ? [inner[1], inner[i === 2 ? 0 : 2], ends[1], ends[0], inner[i === 2 ? 2 : 0], ...outer] : [inner[1], ends[0], inner[0], ends[1], inner[2], ...outer];
});

/** Where the finished rest, each in a way of its own. `y`: how high the seat is. */
export const SEATS = [
  { how: 'bench', u: -0.72 }, { how: 'bench', u: 0.08 }, { how: 'bench', u: 0.78 },
].map((s) => ({ ...s, x: BENCH.x + s.u * Math.cos(BENCH.a) + 0.04, z: BENCH.z - s.u * Math.sin(BENCH.a) + 0.06, a: BENCH.a, y: 0.425 })).concat([
  { how: 'nap', x: 2.05, z: -0.55, a: 1.0, y: 0.1 },
  { how: 'grass', x: -1.75, z: 0.75, a: 0.35, y: 0.1 },
  { how: 'edge', ...onBed(BEDS[3], -0.2, -0.98), a: BEDS[3].a + Math.PI + 0.12, y: 0.36 },
  { how: 'edge', ...onBed(BEDS[2], 0.5, -0.98), a: BEDS[2].a + Math.PI - 0.12, y: 0.36 },
]);

// ------------------------------------------------------------------ walking
const RECTS = [
  ...BEDS.map((b) => ({ x: b.x, z: b.z, a: b.a, w: b.w / 2 + 0.24, d: b.d / 2 + 0.22 })),
  { x: SHED.x, z: SHED.z, a: 0, w: SHED.w / 2 + 0.3, d: SHED.d / 2 + 0.3 },
  { x: BENCH.x, z: BENCH.z, a: BENCH.a, w: 1.25, d: 0.33 },
  { x: CART.x + 0.4, z: CART.z, a: CART.a, w: 1.45, d: 0.85 },
  { x: (GATE.x - 0.95 - WALL_X) / 2, z: WALL_Z, a: 0, w: (GATE.x - 0.95 + WALL_X) / 2, d: 0.35 },
  { x: (GATE.x + 0.95 + WALL_X) / 2, z: WALL_Z, a: 0, w: (WALL_X - GATE.x - 0.95) / 2, d: 0.35 },
];
const ROUNDS = [{ ...TREE, r: 1.28 }, { ...BATH, r: 0.6 }];

export function blocked(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L2 = dx * dx + dz * dz || 1e-9;
  for (const c of ROUNDS) {
    const t = clamp(((c.x - ax) * dx + (c.z - az) * dz) / L2);
    if (Math.hypot(ax + dx * t - c.x, az + dz * t - c.z) < c.r) return true;
  }
  for (const r of RECTS) {
    const c = Math.cos(r.a), s = Math.sin(r.a);
    const px = (ax - r.x) * c - (az - r.z) * s, pz = (ax - r.x) * s + (az - r.z) * c;
    const ex = dx * c - dz * s, ez = dx * s + dz * c;
    let t0 = 0, t1 = 1, hit = true;
    for (const [o, e, h] of [[px, ex, r.w], [pz, ez, r.d]]) {
      if (Math.abs(e) < 1e-9) { if (Math.abs(o) > h) hit = false; continue; }
      const a = (-h - o) / e, b = (h - o) / e;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    }
    if (hit && t0 < t1) return true;
  }
  return false;
}

export const LANE = { x: 10.3, z: -7.75 };
const NODES = [
  ...Array.from({ length: 16 }, (_, i) => ({ x: 4.9 * Math.sin((i / 16) * Math.PI * 2), z: -1.35 + 3.75 * Math.cos((i / 16) * Math.PI * 2) })),
  { x: 0, z: 3.4 }, { x: 0, z: 6.4 }, { x: 4.9, z: 5.9 }, { x: -4.9, z: 5.9 }, { x: 8.9, z: 3.4 }, { x: -8.9, z: 3.4 }, { x: 5.0, z: 2.95 }, { x: -5.0, z: 2.95 },
  { x: 9.9, z: -0.5 }, { x: -9.9, z: -0.5 }, { x: 6.2, z: -0.95 }, { x: -6.2, z: -0.95 }, { x: 9.6, z: -2.9 }, { x: -9.6, z: -2.9 }, { x: 7.7, z: -5.4 }, { x: -7.6, z: -5.5 },
  { x: GATE.x, z: -5.3 }, { x: GATE.x, z: -7.7 }, { ...LANE },
];
const LINKS = NODES.map((a, i) => NODES.flatMap((b, j) => (i !== j && !blocked(a.x, a.z, b.x, b.z) ? [[j, Math.hypot(a.x - b.x, a.z - b.z)]] : [])));

/** The way from a to b as points to walk through, round whatever is in between. */
export function route(a, b) {
  if (!blocked(a.x, a.z, b.x, b.z)) return [b];
  const cost = NODES.map((n) => (blocked(a.x, a.z, n.x, n.z) ? Infinity : Math.hypot(a.x - n.x, a.z - n.z)));
  // Someone hemmed in (a seat on a bed's edge) steps out to the nearest way.
  if (cost.every((c) => c === Infinity)) NODES.forEach((n, i) => (cost[i] = Math.hypot(a.x - n.x, a.z - n.z) * 3));
  const end = NODES.map((n) => (blocked(n.x, n.z, b.x, b.z) ? Infinity : Math.hypot(b.x - n.x, b.z - n.z)));
  if (end.every((c) => c === Infinity)) NODES.forEach((n, i) => (end[i] = Math.hypot(b.x - n.x, b.z - n.z) * 3));
  const from = NODES.map(() => -1);
  const done = new Set();
  for (;;) {
    let best = -1;
    for (let i = 0; i < NODES.length; i++) if (!done.has(i) && cost[i] < Infinity && (best < 0 || cost[i] < cost[best])) best = i;
    if (best < 0) break;
    done.add(best);
    for (const [j, d] of LINKS[best]) if (cost[best] + d < cost[j]) { cost[j] = cost[best] + d; from[j] = best; }
  }
  let k = 0;
  for (let i = 1; i < NODES.length; i++) if (cost[i] + end[i] < cost[k] + end[k]) k = i;
  const out = [b];
  for (; k >= 0; k = from[k]) out.unshift({ ...NODES[k] });
  return out;
}

/** The stones people have trodden: along the ring, to the gate, the shed and the front. */
export const STONES = (() => {
  const r = dice(31);
  const out = [];
  const add = (x, z, s) => { if (inBed(x, z, 0.32) < 0 && !out.some((o) => Math.hypot(o.x - x, o.z - z) < (o.s + s) * 0.9)) out.push({ x, z, s, a: r.range(0, 6.3) }); };
  const line = (pts, wide = 0.2) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.42);
      for (let k = 0; k < n; k++) add(ax + ((bx - ax) * k) / n + r.range(-wide, wide), az + ((bz - az) * k) / n + r.range(-wide, wide), r.range(0.2, 0.31));
    }
  };
  line(Array.from({ length: 33 }, (_, i) => [4.85 * Math.sin((i / 32) * Math.PI * 2), -1.35 + 3.7 * Math.cos((i / 32) * Math.PI * 2)]));
  line([[GATE.x - 0.25, -8.4], [GATE.x - 0.25, -4.4], [4.7, -2.2]], 0.12);
  line([[GATE.x + 0.3, -8.4], [GATE.x + 0.3, -4.6]], 0.12);
  line([[0.1, 2.5], [-0.1, 4.4], [0.15, 7.0]], 0.24);
  line([[-4.75, -4.4], [-4.3, -3.2]], 0.1);
  return out;
})();
