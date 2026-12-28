// The six beds. A plant has its own day to come up, pace, size, lean and spring; it hears the wind,
// the rain, a gardener's trowel and a beetle's weight by itself, and its fruit follows it.
import { Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, Euler } from 'three';
import { KINDS } from './plants.js';
import { BEDS, onBed } from './layout.js';
import { Mood, Stem, clamp, dice, span, toward } from './life.js';

const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), col = new Color();
const STIFF = { cabbage: 7, pumpkin: 5, mushroom: 6, standard: 3.2, vine: 4, beans: 3.4, berrybush: 2.2, tomato: 2, chard: 2.2, strawberry: 2.6, sunflower: 1.1, tulip: 1.1, foxglove: 1.1 };
const SOIL = 0.33;

export class Beds {
  constructor(leafMats) {
    this.group = new Group();
    this.leafMats = leafMats;
    this.plants = [];
    this.wetness = BEDS.map(() => 0);
    this.w = {};
  }

  set(theme, seed) {
    this.group.traverse((o) => o.isInstancedMesh && o.geometry.dispose());
    this.group.clear();
    this.plants = [];
    const r = dice(seed * 7 + 5);
    theme.beds.forEach((spec, bi) => {
      const [kind, rows, cols, ...extra] = theme.swap?.[bi] && r.chance(0.5) ? theme.swap[bi] : spec;
      const bed = BEDS[bi];
      const mine = [];
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const u = ((j + 0.5) / cols - 0.5) * 3.0 + r.range(-0.07, 0.07) + (i % 2 ? 0.08 : -0.08) * (rows > 1 ? 1 : 0);
        const v = rows === 1 ? r.range(-0.12, 0.12) : ((i + 0.5) / rows - 0.5) * 1.36 + r.range(-0.06, 0.06);
        const at = onBed(bed, u, v);
        const plant = {
          bed: bi, kind, x: at.x, z: at.z, turn: r.range(0, 6.28), k: r.about(0.24) * (kind === 'pumpkin' ? 1.12 : 1), lean: [r.range(-0.07, 0.07), r.range(-0.07, 0.07)],
          // When in the journey it comes up, and how long it takes over it.
          up: 0.01 + bi * 0.098 + r.range(0, 0.075), takes: r.range(0.29, 0.38), late: r(), pace: r.range(0.35, 1.1), age: -1,
          stem: new Stem(r, STIFF[kind] ?? 1.5), mood: new Mood(r), shiver: 0, quick: r.range(1.4, 4), rain: 0, pest: 0, sag: 0, shape: r.int(3), seed: r(), tint: [r.range(0.86, 1.13), r.range(0.9, 1.1), r.range(0.86, 1.1)],
        };
        mine.push(plant);
      }
      for (let v = 0; v < 3; v++) {
        const group = mine.filter((o) => o.shape === v);
        const g = KINDS[kind](dice(seed + bi * 31 + v * 101), theme.c, ...extra);
        if (!group.length) continue;
        const geo = g.geometry();
        const glow = theme.glow && ['mushroom', 'moonflower', 'lavender', 'foxglove'].includes(kind);
        const im = new InstancedMesh(geo, glow ? this.leafMats.glow : this.leafMats.plant, group.length);
        im.customDepthMaterial = this.leafMats.plantDepth;
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        const life = new InstancedBufferAttribute(new Float32Array(group.length * 4), 4).setUsage(DynamicDrawUsage);
        const wet = new InstancedBufferAttribute(new Float32Array(group.length * 2), 2).setUsage(DynamicDrawUsage);
        geo.setAttribute('aLife', life);
        geo.setAttribute('aWet', wet);
        geo.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(group.map((o) => o.seed)), 1));
        group.forEach((o, i) => {
          Object.assign(o, { im, i, life, wet, spots: g.spots, high: geo.attributes.position.array.reduce((a, y, n) => (n % 3 === 1 ? Math.max(a, y) : a), 0) * o.k });
          im.setMatrixAt(i, m.compose(p.set(o.x, SOIL, o.z), q.setFromEuler(e.set(o.lean[1], o.turn, -o.lean[0])), s.setScalar(o.k)));
          im.setColorAt(i, col.setRGB(...o.tint));
          o.cos = Math.cos(o.turn);
          o.sin = Math.sin(o.turn);
        });
        this.group.add(im);
      }
      this.plants.push(...mine);
    });
  }

  /** Items for the fruit: each hangs on a plant and takes its own time. */
  fruits(r) {
    return this.plants.flatMap((o) => o.spots.map((sp) => {
      const late = r();
      const c = o.cos, n = o.sin;
      const x = (sp.p.x * c + sp.p.z * n) * o.k, z = (-sp.p.x * n + sp.p.z * c) * o.k, y = sp.p.y * o.k;
      return {
        kind: sp.kind, r: sp.r * o.k * r.range(0.9, 1.12), plant: o,
        hook: (out) => {
          const g = span(o.age, 0, 0.9);
          const h = Math.max(0, y) * (0.06 + 0.94 * g);
          const l = (h * h) / (0.55 + h);
          out.set(o.x + x * (0.22 + 0.78 * g) + o.stem.x * l + o.lean[0] * h, SOIL + (y < 0 ? y : h) - o.sag * l * 0.3 + 0.012, o.z + z * (0.22 + 0.78 * g) + o.stem.z * l + o.lean[1] * h);
        },
        swing: () => ({ x: o.stem.x - o.stem.vx * 0.09, z: o.stem.z - o.stem.vz * 0.09 }),
        size: () => span(o.age, 0.58 + late * 0.2, 0.92 + late * 0.16),
        ripeness: () => span(o.age, 0.92 + late * 0.16, 1.08 + late * 0.2),
        picked: () => o.stem.push(r.range(-1.3, 1.3), r.range(-1.3, 1.3)),
      };
    }));
  }

  nearest(x, z, within = 0.6, bed = -1) {
    let best = null, d = within;
    for (const o of this.plants) {
      if (bed >= 0 && o.bed !== bed) continue;
      const l = Math.hypot(o.x - x, o.z - z);
      if (l < d) { d = l; best = o; }
    }
    return best;
  }

  /** `clouds`: where it rains now, [{x, z, r, k}]. */
  update(dt, progress, stir, wind, clouds) {
    const jump = progress < (this.p ?? 0) - 0.05 || this.p === undefined;
    this.p = progress;
    for (const o of this.plants) {
      const k = o.mood.update(dt, stir);
      const age = (progress - o.up) / o.takes;
      // Growth comes in small spurts of its own; nothing grows while the garden is still.
      if (jump || o.age < -0.99) o.age = age;
      else if (stir && age > o.age) o.age = Math.min(age, o.age + dt * o.pace * (0.02 + Math.max(0, age - o.age) * 1.6));
      const w = wind.at(o.x, o.z, this.w);
      o.stem.update(dt, w.x * 0.62 * k, w.z * 0.62 * k, k);
      o.shiver = toward(o.shiver, w.k * k * 1.3, o.quick, dt);
      let rain = 0;
      for (const c of clouds) rain = Math.max(rain, c.k * clamp(1.25 - Math.hypot(c.x - o.x, c.z - o.z) / c.r));
      o.rain = toward(o.rain, rain * k, o.quick, dt);
      o.sag = toward(o.sag, o.pest, 1.5, dt);
      const g = clamp(o.age);
      const { life, wet, i, cos, sin, stem } = o;
      life.setXYZW(i, g, stem.x * cos - stem.z * sin, stem.x * sin + stem.z * cos, o.shiver);
      wet.setXY(i, o.rain, o.sag);
      life.needsUpdate = wet.needsUpdate = true;
    }
    BEDS.forEach((b, i) => {
      let rain = 0;
      for (const c of clouds) rain = Math.max(rain, c.k * clamp(1.3 - Math.hypot(c.x - b.x, c.z - b.z) / (c.r + 0.8)));
      this.wetness[i] = clamp(this.wetness[i] + dt * (rain * 0.55 - (stir ? 0.018 : 0)));
    });
  }
}
