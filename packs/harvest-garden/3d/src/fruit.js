// Everything that can be picked. Each fruit sets, swells, ripens and swings in its own time, and at
// the harvest leaves in its own moment, along its own arc, for its own place in the heap.
import { BufferAttribute, Color, DynamicDrawUsage, Group, InstancedMesh, LatheGeometry, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, span } from './life.js';

// White vertices take the ripening colour; painted ones (a stalk, a calyx, seeds) keep theirs.
function tint(geo, color) {
  const c = new Color(color);
  geo.deleteAttribute('uv');
  const a = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  geo.setAttribute('color', new BufferAttribute(a, 3));
  return geo;
}
const white = (g) => tint(g, '#ffffff');
/** A turned shape of radius about 1 from (radius, height) pairs, with optional ribs. */
function turned(points, seg = 14, ribs = 0, deep = 0) {
  const g = new LatheGeometry(points.map(([r, y]) => new Vector2(Math.max(r, 0.0001), y)), seg);
  if (ribs) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 - deep * Math.pow(Math.abs(Math.cos((Math.atan2(p.getZ(i), p.getX(i)) * ribs) / 2)), 6);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
  }
  g.computeVertexNormals();
  return g;
}
function calyx(n, len, y, color, wid = 0.34) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g = new SphereGeometry(1, 5, 3);
    g.scale(len / 2, 0.05, wid / 2);
    g.translate(len / 2, 0, 0);
    g.rotateZ(-0.25);
    g.rotateY((i / n) * Math.PI * 2);
    g.translate(0, y, 0);
    parts.push(tint(g, color));
  }
  return parts;
}
const twig = (y, h, color = '#6b4a2c', r = 0.07) => tint(turned([[r, 0], [r * 0.8, h * 0.6], [r * 1.2, h], [0, h]], 6).translate(0, y, 0), color);
const round = (sq = 0.92) => white(turned([[0, -0.9], [0.5, -0.86 * sq], [0.88, -0.45], [1, 0], [0.9, 0.46], [0.5, 0.8 * sq], [0.12, 0.72], [0, 0.66]]));

const SHAPES = {
  tomato: () => mergeGeometries([white(turned([[0, -0.82], [0.5, -0.78], [0.9, -0.42], [1.02, 0], [0.9, 0.42], [0.5, 0.7], [0.1, 0.62], [0, 0.6]], 16, 5, 0.06)), ...calyx(5, 0.7, 0.72, '#4a7a2c'), twig(0.6, 0.45, '#4a7a2c')]),
  apple: () => mergeGeometries([white(turned([[0, -0.72], [0.28, -0.84], [0.66, -0.7], [0.92, -0.25], [1, 0.12], [0.9, 0.5], [0.58, 0.76], [0.2, 0.72], [0, 0.56]], 16, 5, 0.04)), twig(0.5, 0.6)]),
  pear: () => mergeGeometries([white(turned([[0, -0.95], [0.5, -0.88], [0.85, -0.5], [0.86, -0.1], [0.6, 0.38], [0.42, 0.8], [0.25, 1.05], [0, 1.08]])), twig(1.0, 0.45)]),
  orange: () => mergeGeometries([round(), ...calyx(5, 0.22, 0.72, '#5d8038', 0.2)]),
  lemon: () => mergeGeometries([white(turned([[0, -1.28], [0.16, -1.15], [0.5, -0.85], [0.84, -0.4], [0.9, 0], [0.8, 0.45], [0.45, 0.88], [0.14, 1.05], [0, 1.08]])), twig(1.0, 0.25, '#5d8038')]),
  cherry: () => mergeGeometries([round(1), twig(0.6, 2.2, '#6f8a3a', 0.05)]),
  glowfruit: () => mergeGeometries([round(), twig(0.6, 0.5)]),
  pumpkin: () => mergeGeometries([white(turned([[0, -0.6], [0.4, -0.66], [0.86, -0.42], [1, 0], [0.88, 0.42], [0.45, 0.64], [0.12, 0.5], [0, 0.46]], 40, 10, 0.17)), twig(0.42, 0.55, '#6f7a34', 0.13)]),
  head: () => mergeGeometries([white(turned([[0, -0.9], [0.6, -0.75], [0.95, -0.2], [0.92, 0.35], [0.55, 0.82], [0, 0.95]], 14)), ...[0, 1, 2, 3].map((i) => { const g = new SphereGeometry(1.05, 8, 6, 0, 1.9, 0.25, 1.5); g.rotateY(i * 1.65); g.scale(1, 0.98, 1); return tint(g, i % 2 ? '#b9d486' : '#a3c26c'); })]),
  carrot: () => mergeGeometries([white(turned([[0, -3.4], [0.16, -3.0], [0.4, -2.0], [0.66, -1.0], [0.92, -0.2], [1, 0.1], [0.8, 0.36], [0.2, 0.42], [0, 0.42]], 12)), ...[0, 1, 2, 3, 4].map((i) => { const g = turned([[0.09, 0], [0.05, 1.1], [0, 1.2]], 5); g.rotateZ(0.35); g.rotateY(i * 1.26); g.translate(0, 0.35, 0); return tint(g, '#6f9a3e'); })]),
  beet: () => mergeGeometries([white(turned([[0, -1.6], [0.1, -1.2], [0.6, -0.75], [1, -0.1], [0.85, 0.5], [0.3, 0.8], [0, 0.8]])), twig(0.75, 0.5, '#d8364f', 0.12)]),
  pod: () => { const g = turned([[0, -2.3], [0.16, -2.1], [0.32, -1.2], [0.3, -0.2], [0.18, 0.5], [0, 0.65]], 8, 0); g.scale(1, 1, 0.6); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.13 * p.getY(i) ** 2); return mergeGeometries([white(g), twig(0.55, 0.4, '#5d8038')]); },
  strawberry: () => { const parts = [white(turned([[0, -1.25], [0.3, -1.1], [0.78, -0.4], [1, 0.2], [0.85, 0.62], [0.3, 0.78], [0, 0.78]], 12)), ...calyx(6, 0.75, 0.82, '#5d8f3a', 0.32)]; for (let i = 0; i < 22; i++) { const t = i / 22, y = 0.55 - t * 1.5, q = Math.max(0.2, 0.98 - Math.max(0, -y) * 0.62 - Math.max(0, y - 0.2) * 0.5); const g = new SphereGeometry(0.07, 4, 3); g.translate(Math.cos(i * 2.4) * q, y, Math.sin(i * 2.4) * q); parts.push(tint(g, '#f7dd86')); } return mergeGeometries(parts); },
  raspberry: () => { const parts = []; for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26, q = Math.sqrt(1 - y * y); const g = new SphereGeometry(0.34, 5, 4); g.translate(Math.cos(i * 2.4) * q * 0.72, y * 0.95, Math.sin(i * 2.4) * q * 0.72); parts.push(white(g)); } return mergeGeometries([...parts, ...calyx(5, 0.6, 1.05, '#6f9a3e', 0.25)]); },
  blueberry: () => mergeGeometries([round(1), ...calyx(5, 0.34, 0.68, '#31406b', 0.2)]),
  grapes: () => { const parts = []; for (let i = 0; i < 30; i++) { const t = i / 30, q = (1 - t) * 0.75; const g = new SphereGeometry(0.27, 6, 5); g.translate(Math.cos(i * 2.4) * q, 0.7 - t * 2.1, Math.sin(i * 2.4) * q * 0.8); parts.push(white(g)); } return mergeGeometries([...parts, twig(0.7, 0.7)]); },
  spark: () => white(new SphereGeometry(1, 8, 6)),
};
/** Unripe and ripe. The tree's own fruit takes its colour from the theme. */
const COLORS = {
  tomato: ['#8fae3c', '#e0331c'], pumpkin: ['#7f9a3a', '#ee7d1a'], head: ['#a9c26a', '#cfe39a'], carrot: ['#d9a25a', '#f0701c'], beet: ['#b05a6a', '#a3173c'], pod: ['#8fb552', '#5f9a34'],
  strawberry: ['#dfe6b0', '#e02a26'], raspberry: ['#e3d3a0', '#d2244c'], blueberry: ['#9db58a', '#3b4f9e'], orange: ['#7f9a3a', '#f58a1c'], lemon: ['#8fae4a', '#f7d423'], grapes: ['#a9bf62', '#6b2f7a'], spark: ['#2a6f7a', '#a5fff0'], apple: ['#a3b552', '#d8301f'], pear: ['#8fae4a', '#d9b62f'], cherry: ['#a9b552', '#b3122e'], glowfruit: ['#4f7a6a', '#ffc24a'],
};
const ROOTS = new Set(['carrot', 'beet']);
const HEAVY = new Set(['pumpkin', 'head', 'carrot', 'beet']);

const m = new Matrix4(), q = new Quaternion(), q2 = new Quaternion(), p = new Vector3(), s = new Vector3(), col = new Color(), UP = new Vector3(0, 1, 0);

export class Fruit {
  constructor() {
    this.group = new Group();
    this.list = [];
    this.meshes = [];
  }

  /** `places`: where each may land, best first: { p, ride } (`ride`: in the cart). `items`: { kind, r, hook(out), swing() → {x, z}, size(), ripeness(), picked(), ripeColor? } */
  set(items, r, places) {
    this.group.clear();
    for (const me of this.meshes) { me.geometry.dispose(); me.material.dispose(); }
    this.meshes = [];
    this.list = items;
    const byKind = new Map();
    for (const f of items) byKind.set(f.kind, [...(byKind.get(f.kind) ?? []), f]);
    // Each one's own moment in the harvest, and its own arc.
    const slots = [...places];
    const order = items.map((f) => f).sort(() => r() - 0.5);
    order.forEach((f, i) => {
      f.leaves = 0.6 + (i / order.length) * 10.5 + r.range(-0.9, 0.9);
      f.flight = r.range(0.95, 1.7);
      f.high = r.range(1.3, 2.9);
      f.spin = r.range(-7, 7);
      f.turn = r.range(0, 6.28);
      f.tip = r.range(-0.4, 0.4);
      f.green = r();
      f.late = r.range(0, 1);
      f.slot = slots.length ? slots.splice(HEAVY.has(f.kind) ? 0 : Math.min(slots.length - 1, r.int(Math.max(1, slots.length * 0.6))), 1)[0] : null;
    });
    for (const [kind, list] of byKind) {
      const glow = kind === 'spark' || kind === 'glowfruit';
      const mat = new MeshStandardMaterial({ vertexColors: true, roughness: kind === 'pod' || kind === 'head' ? 0.6 : 0.34 });
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(mix(color, color * instanceColor, step(2.9, color.r + color.g + color.b)), 1.0);');
        if (glow) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vColor.rgb * 2.6;');
      };
      mat.customProgramCacheKey = () => `fruit${glow}`;
      const geo = SHAPES[kind]();
      const im = new InstancedMesh(mergeVertices(geo), mat, list.length);
      im.instanceMatrix.setUsage(DynamicDrawUsage);
      for (let i = 0; i < list.length; i++) im.setColorAt(i, col.set('#ffffff'));
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      list.forEach((f, i) => { f.im = im; f.i = i; f.colors = (f.ripeColor ? [COLORS[kind][0], f.ripeColor] : COLORS[kind]).map((c) => new Color(c)); f.shown = undefined; });
      this.meshes.push(im);
      this.group.add(im);
    }
  }

  /**
   * `harvest`: seconds into it, or -1. `cart`: its matrix (fruit rides in it once it lands).
   * `land(f)` is called as each one lands.
   */
  update(harvest, cart, land) {
    for (const f of this.list) {
      const grown = f.size();
      const ripe = f.ripeness();
      let k = f.r * grown;
      const t = harvest < 0 ? -1 : (harvest - f.leaves) / f.flight;
      if (t < 0 || !f.slot) {
        // On the plant: hangs from its hook and swings behind it. A root sits with its shoulder out of the soil.
        f.hook(p);
        const sw = f.swing();
        q.setFromAxisAngle(UP, f.turn);
        if (!ROOTS.has(f.kind) && !HEAVY.has(f.kind)) {
          q2.set(sw.z * 0.9 + f.tip * 0.4, 0, -sw.x * 0.9 + f.tip * 0.3, 1).normalize();
          q.premultiply(q2);
        }
        // It trembles before it goes.
        if (harvest > f.leaves - 0.5 && f.slot) q.premultiply(q2.set(0, 0, Math.sin((harvest + f.late) * 34) * 0.09, 1).normalize());
        if (harvest >= 0 && !f.slot) k *= 1 - span(harvest, f.leaves, f.leaves + 0.4);
      } else {
        f.hook(p);
        s.copy(f.slot.p);
        if (f.slot.ride) s.applyMatrix4(cart);
        const e = clamp(t);
        if (e < 1) {
          // Plucked: a quick pop straight out, then over to the cart.
          const go = smooth(e * 0.85 + 0.15 * e * e);
          p.lerp(s, go);
          p.y += Math.sin(Math.PI * Math.pow(e, 0.8)) * f.high;
          q.setFromAxisAngle(UP, f.turn + f.spin * e);
          q2.set(Math.sin(f.spin) * e, 0, Math.cos(f.spin) * e, 1).normalize();
          q.premultiply(q2);
        } else {
          if (!f.landed) { f.landed = true; f.hit = harvest > f.leaves + f.flight + 1 ? -9 : harvest; land?.(f); }
          const b = harvest - (f.hit ?? -9);
          p.copy(s);
          p.y += Math.abs(Math.sin(b * 9)) * 0.1 * Math.exp(-b * 5);
          q.setFromAxisAngle(UP, f.turn + f.spin);
          q2.set(Math.sin(f.spin) * 0.8, 0, Math.cos(f.spin) * 0.8, 1).normalize();
          q.premultiply(q2);
          const sc = HEAVY.has(f.kind) && f.kind !== 'head' ? 0.75 : 1;
          k *= sc;
        }
      }
      if (t < 0) f.landed = f.gone = false;
      else if (!f.gone) { f.gone = true; if (t < 0.5) f.picked?.(); }
      f.im.setMatrixAt(f.i, m.compose(p, q, s.setScalar(Math.max(k, 0.0001))));
      if (f.shown === undefined || Math.abs(f.shown - ripe) > 0.004) {
        f.shown = ripe;
        const c = col.copy(f.colors[0]).lerp(f.colors[1], ripe);
        const v = lerp(0.88, 1.1, f.green);
        f.im.setColorAt(f.i, c.multiplyScalar(v));
        f.im.instanceColor.needsUpdate = true;
      }
    }
    for (const im of this.meshes) im.instanceMatrix.needsUpdate = true;
  }
}
