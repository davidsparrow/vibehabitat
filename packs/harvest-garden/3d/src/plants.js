// What grows in the beds. Each kind is a recipe that grows a different plant every time it is
// called; a bed holds three such plants of its kind, each repeated a few times at its own size,
// turn, lean, colour and age. `spots` are where its fruit hangs; the fruit itself is in fruit.js,
// because each one ripens, swings and is picked by itself.
import { Vector3 } from 'three';
import { Growth } from './foliage.js';

const V = (x, y, z) => new Vector3(x, y, z);
const TAU = Math.PI * 2;

/** A stalk that wanders a little on its way up; returns its points. */
function stalk(r, h, wander = 0.06, n = 5, at = V(0, 0, 0)) {
  const pts = [at.clone()];
  let x = at.x, z = at.z;
  for (let i = 1; i <= n; i++) {
    x += r.range(-wander, wander);
    z += r.range(-wander, wander);
    pts.push(V(x, at.y + (h * i) / n, z));
  }
  return pts;
}
const along = (pts, t) => {
  const f = Math.min(pts.length - 1.001, t * (pts.length - 1));
  const i = Math.floor(f);
  return pts[i].clone().lerp(pts[i + 1], f - i);
};
const lobed = (n, deep) => (t) => Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1) ** 0.7) * (1 - deep * Math.abs(Math.sin(t * Math.PI * n)));

export const KINDS = {
  cabbage(r, c) {
    const g = new Growth();
    const n = 15 + r.int(4);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      g.leaf(V(0, 0.02 + t * 0.04, 0), i * 2.4 + r.range(-0.2, 0.2), 0.25 + t * 1.0, { len: 0.4 - t * 0.14 + r.range(-0.03, 0.03), wid: 0.36 - t * 0.1, droop: 0.35 - t * 1.3, cup: 0.45 + t * 0.4, segs: 5, wave: 0.35, color: c.leafDark, tip: t > 0.5 ? c.pale : c.leaf, rib: '#d8e6b4', age: [t * 0.4, 0.35], shape: (x) => Math.sin(Math.PI * Math.min(1, x * 0.72 + 0.2) ** 0.9) });
    }
    g.spots.push({ p: V(0, 0.15, 0), r: 0.15, kind: 'head' });
    return g;
  },
  tomato(r, c) {
    const g = new Growth();
    g.stem([V(0.05, -0.05, 0.02), V(0.05, 1.32, 0.02)], 0.018, 0.016, '#b58a5a', { age: [-1, 0.6] });
    const s = stalk(r, 1.12, 0.05, 7);
    g.stem(s, 0.026, 0.01, c.stem);
    for (let i = 0; i < 11; i++) {
      const t = 0.12 + (i / 11) * 0.86;
      const yaw = i * 2.3 + r.range(-0.4, 0.4);
      const p = along(s, t);
      const l = 0.36 * (1.1 - t * 0.5);
      const mid = p.clone().add(V(Math.cos(yaw) * l * 0.5, l * 0.18, Math.sin(yaw) * l * 0.5));
      g.stem([p, mid], 0.009, 0.005, c.stem, { age: [t * 0.5, 0.2], seg: 3, at: p });
      for (const [a, k] of [[0, 1], [0.85, 0.72], [-0.85, 0.72]]) g.leaf(p.clone().lerp(mid, a ? 0.55 : 1), yaw + a, 0.2, { len: l * k * 0.85, wid: 0.15 * k, droop: 1.2, segs: 4, cup: 0.35, color: c.leafDark, tip: c.leaf, age: [t * 0.5 + 0.08, 0.25], shape: lobed(3, 0.35) });
      if (i > 1 && i < 10) {
        const q = p.clone().add(V(Math.cos(yaw + 1.3) * 0.12, -0.07, Math.sin(yaw + 1.3) * 0.12));
        g.stem([p, q.clone().add(V(0, 0.05, 0))], 0.006, 0.005, c.stem, { age: [0.55, 0.15], seg: 3, at: p });
        g.spots.push({ p: q, r: r.range(0.052, 0.078), kind: 'tomato' });
      }
    }
    return g;
  },
  carrot(r, c) {
    const g = new Growth();
    for (let i = 0; i < 9; i++) {
      const yaw = i * 2.4 + r.range(-0.3, 0.3);
      const len = r.range(0.36, 0.56);
      const base = V(0, 0.03, 0);
      const p1 = V(Math.cos(yaw) * len * 0.22, len * 0.6, Math.sin(yaw) * len * 0.22);
      const p2 = V(Math.cos(yaw) * len * 0.58, len * 0.92, Math.sin(yaw) * len * 0.58);
      g.stem([base, p1, p2], 0.011, 0.004, c.leaf, { age: [i * 0.03, 0.4], seg: 3, at: base });
      for (let k = 0; k < 8; k++) {
        const t = 0.35 + k * 0.085;
        const p = t < 0.5 ? base.clone().lerp(p1, t * 2) : p1.clone().lerp(p2, t * 2 - 1);
        for (const s of [-1, 1]) g.leaf(p, yaw + s * 1.1, 0.35, { len: 0.13 * (1.25 - t * 0.7), wid: 0.05, droop: 0.7, segs: 3, color: c.leafDark, tip: c.leaf, age: [0.15 + t * 0.4, 0.25], shape: lobed(2, 0.5) });
      }
    }
    g.spots.push({ p: V(0, -0.02, 0), r: r.range(0.058, 0.074), kind: 'carrot' });
    return g;
  },
  pumpkin(r, c) {
    const g = new Growth();
    for (let v = 0; v < 3; v++) {
      const a = (v / 3) * TAU + r.range(-0.4, 0.4);
      const pts = [V(0, 0.03, 0)];
      let yaw = a, x = 0, z = 0;
      for (let i = 1; i < 6; i++) {
        yaw += r.range(-0.5, 0.5);
        x += Math.cos(yaw) * 0.13;
        z += Math.sin(yaw) * 0.13;
        pts.push(V(x, 0.05 + 0.05 * Math.sin(i * 1.7), z));
      }
      g.stem(pts, 0.018, 0.008, c.stem, { seg: 4 });
      for (let i = 0; i < 6; i++) {
        const p = along(pts, 0.1 + i * 0.17);
        const ly = yaw + (i % 2 ? 1.2 : -1.2) + r.range(-0.4, 0.4);
        const top = p.clone().add(V(Math.cos(ly) * 0.1, r.range(0.16, 0.3), Math.sin(ly) * 0.1));
        g.stem([p, top], 0.01, 0.008, c.stem, { age: [i * 0.08, 0.3], seg: 3, at: p });
        g.leaf(top.clone().add(V(-Math.cos(ly) * 0.1, 0.02, -Math.sin(ly) * 0.1)), ly, 0.25, { len: r.range(0.28, 0.38), wid: 0.36, droop: 0.95, cup: 0.3, segs: 5, wave: 0.25, color: c.leafDark, tip: c.leaf, rib: '#a9c56b', age: [i * 0.08 + 0.05, 0.35], shape: lobed(2.5, 0.22) });
      }
      if (r.chance(0.7)) g.flower(along(pts, 0.6).add(V(0.03, 0.12, 0)), { petals: 5, len: 0.12, wid: 0.09, color: '#f29a2e', tip: '#ffc94d', open: 0.8, age: [0.55, 0.2] });
    }
    g.spots.push({ p: V(0.12, 0.15, 0.1), r: r.range(0.17, 0.24), kind: 'pumpkin' });
    if (r.chance(0.6)) g.spots.push({ p: V(-0.24, 0.1, -0.12), r: r.range(0.11, 0.15), kind: 'pumpkin' });
    return g;
  },
  beans(r, c) {
    const g = new Growth();
    const top = V(0, 1.55, 0);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.4;
      const foot = V(Math.cos(a) * 0.3, -0.04, Math.sin(a) * 0.3);
      const head = top.clone().add(V(-Math.cos(a) * 0.05, r.range(0, 0.12), -Math.sin(a) * 0.05));
      g.stem([foot, head], 0.016, 0.012, '#c2a06a', { age: [-1, 0.6] });
      const vine = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        return foot.clone().lerp(head, t * r.range(0.93, 0.97)).add(V(Math.cos(t * 26 + k) * 0.035, 0, Math.sin(t * 26 + k) * 0.035));
      });
      g.stem(vine, 0.011, 0.006, c.stem, { seg: 3, age: [0.02, 0.5], at: foot });
      for (let i = 0; i < 9; i++) {
        const t = 0.08 + i * 0.1;
        const p = along(vine, t);
        const yaw = i * 2.2 + k;
        for (const [d, l] of [[0, 1], [0.9, 0.8], [-0.9, 0.8]]) g.leaf(p, yaw + d, 0.35, { len: 0.17 * l * r.range(0.85, 1.15), wid: 0.13 * l, droop: 1.1, segs: 3, color: c.leafDark, tip: c.leaf, age: [t * 0.6, 0.22] });
        if (i % 3 === 1) g.flower(p.clone().add(V(Math.cos(yaw + 2) * 0.07, 0.02, Math.sin(yaw + 2) * 0.07)), { petals: 4, len: 0.05, wid: 0.045, color: c.bloom2, tip: '#ff8a6a', open: 0.7, yaw: yaw + 2, pitch: 0.3, age: [0.6 + t * 0.15, 0.15], segs: 2 });
        if (i > 1 && i % 2 === 0) g.spots.push({ p: p.clone().add(V(Math.cos(yaw + 1.6) * 0.075, -0.02, Math.sin(yaw + 1.6) * 0.075)), r: r.range(0.045, 0.06), kind: 'pod' });
      }
    }
    return g;
  },
  chard(r, c) {
    const g = new Growth();
    const stalkColor = r.pick(['#d8364f', '#f0a32e', '#e8538a', '#f2d23c']);
    for (let i = 0; i < 9; i++) {
      const yaw = i * 2.4 + r.range(-0.2, 0.2);
      const h = r.range(0.24, 0.42) * (1 - i * 0.03);
      const p = V(Math.cos(yaw) * 0.12, h, Math.sin(yaw) * 0.12);
      g.stem([V(Math.cos(yaw) * 0.03, 0, Math.sin(yaw) * 0.03), p], 0.02, 0.012, stalkColor, { age: [i * 0.05, 0.4], seg: 4, at: V(0, 0, 0) });
      g.leaf(p.clone().add(V(0, -0.03, 0)), yaw, 1.15, { len: 0.38, wid: 0.23, droop: 1.35, cup: 0.3, segs: 6, wave: 0.55, color: '#2f5a26', tip: c.leaf, rib: stalkColor, age: [i * 0.05 + 0.12, 0.4] });
    }
    g.spots.push({ p: V(0.1, 0.05, 0.08), r: 0.07, kind: 'beet' });
    return g;
  },
  sunflower(r, c) {
    const g = new Growth();
    const h = r.range(1.05, 1.5);
    const s = stalk(r, h, 0.035, 6);
    g.stem(s, 0.032, 0.02, c.stem);
    for (let i = 0; i < 7; i++) {
      const t = 0.14 + i * 0.11;
      g.leaf(along(s, t), i * 2.5, 0.4, { len: 0.34 * (1.15 - t * 0.6), wid: 0.22, droop: 1.3, segs: 5, color: c.leafDark, tip: c.leaf, rib: '#9dbb62', age: [t * 0.6, 0.3] });
    }
    const top = s[s.length - 1];
    g.flower(top, { petals: 15, len: 0.23, wid: 0.085, color: '#ef9a1f', tip: '#ffd23f', eye: '#5a3216', eyeR: 0.12, open: 0.1, droop: 0.2, rows: 2, pitch: 0.55, yaw: Math.PI / 2 + r.range(-0.7, 0.7), age: [0.62, 0.3] });
    return g;
  },
  tulip(r, c) {
    const g = new Growth();
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + r.range(-0.5, 0.5);
      const at = V(Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13);
      const h = r.range(0.4, 0.6);
      const s = stalk(r, h, 0.02, 4, at);
      g.stem(s, 0.014, 0.011, c.leaf);
      for (let i = 0; i < 3; i++) g.leaf(at, a + i * 2.2, 1.25, { len: r.range(0.32, 0.44), wid: 0.085, droop: 0.8, cup: 0.7, segs: 5, color: c.leafDark, tip: '#7fae6b', age: [i * 0.08, 0.4] });
      const col = r.pick(c.blooms);
      const top = s[s.length - 1];
      for (let j = 0; j < 6; j++) g.leaf(top, (j / 6) * TAU, 0.75 + (j % 2) * 0.15, { len: 0.17, wid: 0.12, droop: -1.0, cup: 0.7, segs: 4, color: col, tip: col, rib: '#fff0d0', age: [0.55 + k * 0.05, 0.25], shape: (t) => Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.7)) });
    }
    return g;
  },
  lavender(r, c) {
    const g = new Growth();
    for (let i = 0; i < 22; i++) {
      const yaw = i * 2.4;
      const out = Math.sqrt(i / 22);
      const len = r.range(0.42, 0.62) * (1.1 - out * 0.25);
      const el = Math.PI / 2 - out * 0.75;
      const d = V(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el));
      const p = d.clone().multiplyScalar(len);
      g.stem([V(0, 0, 0), p], 0.006, 0.005, '#8aa06f', { seg: 3, age: [i * 0.01, 0.4], at: V(0, 0, 0) });
      if (i % 2 === 0) g.leaf(d.clone().multiplyScalar(len * 0.15), yaw + 0.8, 0.9, { len: 0.2, wid: 0.025, droop: 0.5, segs: 2, color: '#6f8a62', tip: '#a5b78e', age: [0.05, 0.3] });
      for (let k = 0; k < 6; k++) g.ball(p.clone().addScaledVector(d, k * 0.024 - 0.04), 0.021 - k * 0.0018, k % 2 ? c.spire : c.spire2, { seg: 5, rings: 2, squash: 0.85, age: [0.45 + r() * 0.2 + k * 0.03, 0.15], from: p });
    }
    return g;
  },
  rose(r, c) {
    const g = new Growth();
    const col = r.pick(c.blooms);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + r.range(-0.3, 0.3);
      const pts = [V(0, 0, 0), V(Math.cos(a) * 0.08, 0.24, Math.sin(a) * 0.08), V(Math.cos(a) * r.range(0.15, 0.28), r.range(0.5, 0.85), Math.sin(a) * r.range(0.15, 0.28))];
      g.stem(pts, 0.017, 0.009, '#5d7a3a', { seg: 4 });
      for (let i = 0; i < 8; i++) {
        const p = along(pts, 0.25 + i * 0.1);
        g.leaf(p, i * 2.4 + k, 0.4, { len: r.range(0.1, 0.16), wid: 0.085, droop: 0.9, segs: 3, color: c.leafDark, tip: c.leaf, age: [0.1 + i * 0.05, 0.3] });
      }
      const top = pts[2];
      g.flower(top, { petals: 6, len: 0.11, wid: 0.115, color: col, tip: col, open: 0.25, droop: -0.75, rows: 3, cup: 0.75, eye: col, eyeR: 0.035, pitch: 1.1, yaw: a, age: [0.55 + k * 0.05, 0.28] });
    }
    return g;
  },
  daisy(r, c) {
    const g = new Growth();
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const d = 0.05 + 0.2 * Math.sqrt(i / 12);
      const at = V(Math.cos(a) * d * 0.5, 0, Math.sin(a) * d * 0.5);
      const h = r.range(0.25, 0.5);
      const top = V(Math.cos(a) * d * 1.3, h, Math.sin(a) * d * 1.3);
      g.stem([at, at.clone().lerp(top, 0.5).add(V(0, 0.03, 0)), top], 0.007, 0.005, c.stem, { seg: 3 });
      g.leaf(at, a, 0.7, { len: 0.2, wid: 0.05, droop: 1.1, segs: 3, color: c.leafDark, tip: c.leaf, age: [i * 0.02, 0.35], shape: lobed(3, 0.4) });
      g.flower(top, { petals: 10, len: 0.075, wid: 0.036, color: '#fff6ea', tip: r.pick(['#ffffff', '#ffd9e4', '#ffffff']), eye: '#f2b22e', eyeR: 0.026, open: 0.12, segs: 2, pitch: 1.25, yaw: a, age: [0.5 + r() * 0.25, 0.2] });
    }
    return g;
  },
  foxglove(r, c) {
    const g = new Growth();
    for (let i = 0; i < 8; i++) g.leaf(V(0, 0.01, 0), i * 2.4, 0.55, { len: r.range(0.28, 0.4), wid: 0.14, droop: 1.1, segs: 5, color: c.leafDark, tip: c.leaf, rib: '#a9c58a', age: [i * 0.04, 0.35] });
    for (let k = 0; k < 2; k++) {
      const at = V((k - 0.5) * 0.16, 0, r.range(-0.05, 0.05));
      const s = stalk(r, r.range(0.95, 1.4), 0.03, 6, at);
      g.stem(s, 0.019, 0.007, c.stem);
      const col = r.pick(c.blooms);
      for (let i = 0; i < 17; i++) {
        const t = 0.36 + (i / 17) * 0.62;
        const p = along(s, t);
        const yaw = Math.PI / 2 + Math.sin(i * 2.4) * 1.5;
        const l = 0.14 * (1.25 - t);
        for (let j = 0; j < 4; j++) g.leaf(p, yaw + (j - 1.5) * 0.42, -0.25 + (j % 2) * 0.32, { len: l + 0.045, wid: 0.06 * (1.4 - t), droop: 0.5, cup: 0.5, segs: 2, color: col, tip: '#ffe9f4', age: [0.45 + t * 0.3, 0.14], shape: (x) => 0.45 + 0.55 * x });
      }
    }
    return g;
  },
  strawberry(r, c) {
    const g = new Growth();
    for (let i = 0; i < 12; i++) {
      const yaw = i * 2.4;
      const l = r.range(0.16, 0.3);
      const top = V(Math.cos(yaw) * l * 0.8, l * 0.8, Math.sin(yaw) * l * 0.8);
      g.stem([V(0, 0, 0), top], 0.007, 0.006, c.stem, { seg: 3, age: [i * 0.03, 0.3], at: V(0, 0, 0) });
      for (const d of [0, 1.5, -1.5]) g.leaf(top, yaw + d, 0.15, { len: 0.14, wid: 0.13, droop: 0.8, segs: 3, color: c.leafDark, tip: c.leaf, rib: '#a9c56b', age: [i * 0.03 + 0.1, 0.3], shape: lobed(3.5, 0.18) });
      if (i % 3 === 0) g.flower(top.clone().multiplyScalar(1.05).add(V(0, 0.05, 0)), { petals: 5, len: 0.045, wid: 0.045, color: '#ffffff', eye: '#f2c23c', eyeR: 0.016, open: 0.15, segs: 2, age: [0.45, 0.15] });
      if (i % 2 === 0) g.spots.push({ p: V(Math.cos(yaw + 0.6) * (l + 0.06), 0.06 + r.range(0, 0.06), Math.sin(yaw + 0.6) * (l + 0.06)), r: r.range(0.036, 0.05), kind: 'strawberry' });
    }
    return g;
  },
  /** A small standard tree: `fruit` hangs all round its head. */
  standard(r, c, fruit = 'orange', bloom) {
    const g = new Growth();
    const h = r.range(0.75, 0.95);
    const s = stalk(r, h, 0.035, 5);
    g.stem(s, 0.045, 0.034, '#7a5b40', { seg: 7 });
    const top = s[s.length - 1];
    const o = top.clone().add(V(0, 0.2, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      g.stem([top.clone().add(V(0, -0.04, 0)), o.clone().add(V(Math.cos(a) * 0.24, (i % 3) * 0.14 - 0.08, Math.sin(a) * 0.24))], 0.02, 0.008, '#7a5b40', { seg: 4 });
    }
    const n = 120;
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const a = i * 2.39996;
      const q = Math.sqrt(1 - y * y);
      const d = V(Math.cos(a) * q, y, Math.sin(a) * q);
      const R = 0.36 * r.range(0.78, 1.08);
      g.leaf(o.clone().addScaledVector(d, R * 0.72), a + r.range(-0.6, 0.6), y * 0.9 + 0.2, { len: 0.18, wid: 0.095, droop: 0.9, segs: 3, color: c.leafDark, tip: y > 0 ? c.leaf : c.leafDark, age: [0.1 + r() * 0.35, 0.25] });
      if (i % 7 === 3 && bloom) g.flower(o.clone().addScaledVector(d, R * 1.06), { petals: 5, len: 0.05, wid: 0.045, color: bloom, eye: '#f2d25a', eyeR: 0.013, open: 0.3, segs: 2, pitch: Math.asin(y), yaw: a, age: [0.4 + r() * 0.15, 0.15] });
      if (i % 9 === 4) g.spots.push({ p: o.clone().addScaledVector(d, R * 1.02).add(V(0, -0.05, 0)), r: r.range(0.05, 0.066), kind: fruit });
    }
    return g;
  },
  berrybush(r, c, fruit = 'blueberry') {
    const g = new Growth();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + r.range(-0.3, 0.3);
      const out = r.range(0.14, 0.36);
      const pts = [V(0, 0, 0), V(Math.cos(a) * out * 0.35, 0.3, Math.sin(a) * out * 0.35), V(Math.cos(a) * out, r.range(0.5, 0.78), Math.sin(a) * out)];
      g.stem(pts, 0.015, 0.006, '#7d5a3e', { seg: 4 });
      for (let i = 0; i < 12; i++) {
        const t = 0.25 + i * 0.065;
        const p = along(pts, t);
        g.leaf(p, i * 2.4 + a, 0.35, { len: r.range(0.09, 0.14), wid: 0.06, droop: 0.7, segs: 3, color: c.leafDark, tip: c.leaf, age: [t * 0.5, 0.28] });
        if (i % 3 === 0 && i) g.spots.push({ p: p.clone().add(V(Math.cos(i + a) * 0.055, -0.025, Math.sin(i + a) * 0.055)), r: r.range(0.026, 0.036), kind: fruit });
      }
    }
    return g;
  },
  vine(r, c) {
    const g = new Growth();
    for (const x of [-0.3, 0.3]) g.stem([V(x, -0.05, 0), V(x, 1.2, 0)], 0.022, 0.02, '#8a6844', { age: [-1, 0.5] });
    for (const y of [0.55, 1.12]) g.stem([V(-0.36, y, 0), V(0.36, y, 0)], 0.013, 0.013, '#8a6844', { age: [-1, 0.5] });
    const s = [V(0, 0, 0.02), V(0.03, 0.4, 0.03), V(-0.02, 0.6, 0.03), V(0.02, 1.1, 0.02)];
    g.stem(s, 0.034, 0.018, '#6b4d36', { seg: 6 });
    for (let i = 0; i < 30; i++) {
      const p = V(r.range(-0.42, 0.42), r.range(0.45, 1.28), r.range(-0.08, 0.1));
      g.leaf(p, Math.PI / 2 + r.range(-1.2, 1.2), 0.4, { len: r.range(0.17, 0.24), wid: 0.21, droop: 1.2, segs: 4, color: c.leafDark, tip: c.leaf, rib: '#a9c56b', age: [0.08 + r() * 0.4, 0.28], shape: lobed(2.5, 0.3) });
    }
    for (let i = 0; i < 5; i++) g.spots.push({ p: V(-0.32 + i * 0.16, r.range(0.5, 0.95), 0.15), r: r.range(0.075, 0.095), kind: 'grapes' });
    return g;
  },
  mushroom(r, c) {
    const g = new Growth();
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const d = i ? r.range(0.1, 0.24) : 0;
      const h = i ? r.range(0.14, 0.3) : 0.46;
      const p = V(Math.cos(a) * d, h, Math.sin(a) * d);
      const R = i ? r.range(0.06, 0.11) : 0.17;
      g.stem([V(p.x * 0.8, 0, p.z * 0.8), p], R * 0.32, R * 0.2, '#e8e4d8', { seg: 7, age: [i * 0.05, 0.4] });
      g.ball(p, R, c.glowDeep, { squash: 0.62, seg: 14, rings: 8, top: c.glow, age: [0.1 + i * 0.07, 0.4] });
    }
    for (let i = 0; i < 6; i++) g.leaf(V(0, 0, 0), i * 1.05, 0.7, { len: 0.2, wid: 0.03, droop: 1, segs: 3, color: c.leafDark, tip: c.leaf, age: [0, 0.3] });
    g.spots.push({ p: V(0, 0.68, 0), r: 0.03, kind: 'spark' });
    return g;
  },
  moonflower(r, c) {
    const g = new Growth();
    const s = stalk(r, r.range(0.75, 1.1), 0.05, 6);
    g.stem(s, 0.018, 0.009, c.stem);
    for (let i = 0; i < 12; i++) {
      const t = 0.1 + i * 0.075;
      g.leaf(along(s, t), i * 2.4, 0.5, { len: 0.2, wid: 0.15, droop: 1.1, segs: 4, color: c.leafDark, tip: c.leaf, age: [t * 0.5, 0.3] });
      if (i % 2) {
        const yaw = i * 2.4 + 1.2;
        const p = along(s, t).add(V(Math.cos(yaw) * 0.11, 0.05, Math.sin(yaw) * 0.11));
        g.flower(p, { petals: 6, len: 0.13, wid: 0.11, color: '#9fc4ff', tip: '#ffffff', eye: '#fff2b0', eyeR: 0.02, open: 0.45, pitch: 0.7, yaw, age: [0.5 + r() * 0.2, 0.25] });
      }
    }
    g.spots.push({ p: along(s, 1).add(V(0, 0.08, 0)), r: 0.028, kind: 'spark' });
    return g;
  },
  fern(r, c) {
    const g = new Growth();
    for (let i = 0; i < 11; i++) {
      const yaw = i * 2.4;
      const len = r.range(0.4, 0.62);
      const pts = Array.from({ length: 7 }, (_, k) => {
        const t = k / 6;
        return V(Math.cos(yaw) * len * t * 0.95, len * (1.1 * t - 0.75 * t * t) + 0.02, Math.sin(yaw) * len * t * 0.95);
      });
      g.stem(pts, 0.009, 0.003, c.stem, { seg: 3, age: [i * 0.03, 0.4], at: V(0, 0, 0) });
      for (let k = 1; k < 12; k++) {
        const t = k / 12;
        for (const s2 of [-1, 1]) g.leaf(along(pts, t), yaw + s2 * 1.25, 0.1, { len: 0.17 * (1 - t) + 0.03, wid: 0.036, droop: 0.4, segs: 2, color: c.leafDark, tip: c.leaf, age: [0.1 + t * 0.5, 0.2] });
      }
    }
    return g;
  },
};

const GREEN = { leaf: '#7fa84a', leafDark: '#33591f', pale: '#c9dc9a', stem: '#5d8038', bloom2: '#e8432e' };
/** Each variant's six beds, left to right round the tree, and its colours. `n`: rows and columns. */
export const THEMES = {
  vegetables: {
    c: { ...GREEN, blooms: ['#e0563c'] },
    beds: [['beans', 1, 4], ['cabbage', 2, 5], ['carrot', 3, 7], ['pumpkin', 2, 3], ['chard', 2, 5], ['tomato', 2, 4]],
    tree: { leaf: ['#5f8f35', '#86ad46', '#4a7a30'], blossom: ['#fff1f3', '#ffd3dc'], fruit: 'apple', ripe: '#d8301f', petals: '#ffc4d2' },
    grass: ['#6f9440', '#8fae52', '#5c8038'], soil: '#5a3d28', flowers: false,
  },
  flowers: {
    c: { ...GREEN, leaf: '#86a95a', blooms: ['#d9497a', '#f07a9c', '#f2c14e', '#fff3e8', '#b0427a'], spire: '#8a6ac8', spire2: '#b49be6' },
    beds: [['sunflower', 1, 5], ['lavender', 2, 5], ['tulip', 2, 6], ['daisy', 2, 5], ['rose', 2, 4], ['foxglove', 2, 5]],
    tree: { leaf: ['#8fae5a', '#a9bf6a', '#7a9a4a'], blossom: ['#ff9fbd', '#ffc3d4'], fruit: 'cherry', ripe: '#b3122e', petals: '#ffb3c8', keep: 1 },
    grass: ['#7f9c46', '#9db35c', '#6b8a3e'], soil: '#5e4028', flowers: true,
  },
  orchard: {
    c: { ...GREEN, blooms: ['#f8e3f0'] },
    beds: [['standard', 1, 4, 'lemon', '#ffffff'], ['berrybush', 1, 4, 'raspberry'], ['strawberry', 2, 6], ['strawberry', 2, 6], ['berrybush', 1, 4, 'blueberry'], ['standard', 1, 4, 'orange', '#ffffff']],
    tree: { leaf: ['#4f8a3a', '#79a548', '#3f7030'], blossom: ['#ffffff', '#ffe3ec'], fruit: 'pear', ripe: '#d9b62f', petals: '#ffdbe4' },
    grass: ['#6b9444', '#8cb057', '#55803a'], soil: '#56402a', flowers: true, swap: { 1: ['vine', 1, 4] },
  },
  'night-garden': {
    c: { leaf: '#5f9a86', leafDark: '#1f4a40', pale: '#a5d6c0', stem: '#3f6f58', blooms: ['#cfe6ff', '#e9dcff', '#ffffff'], spire: '#7f8cf0', spire2: '#b9c4ff', glow: '#a5fff0', glowDeep: '#2f9fb8', bloom2: '#cfe6ff' },
    beds: [['moonflower', 1, 5], ['fern', 2, 4], ['mushroom', 2, 5], ['lavender', 2, 5], ['mushroom', 2, 5], ['foxglove', 2, 5]],
    tree: { leaf: ['#4f8a86', '#7fb3aa', '#3a6f74'], blossom: ['#dff0ff', '#b9d4ff'], fruit: 'glowfruit', ripe: '#ffc24a', petals: '#d5e8ff', glow: true },
    grass: ['#3f6f56', '#578a68', '#325c48'], soil: '#3b2b22', flowers: true, glow: true,
  },
};
