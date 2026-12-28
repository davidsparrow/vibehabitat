// The harvest: the cart by the tree fills, rolls out of the gate, and one more jar goes on the shelf.
import { Color, Group, Matrix4, Vector3 } from 'three';
import { CART, GATE, SHELF } from './layout.js';
import { clamp, dice, smooth, span, turn } from './life.js';
import { THEMES } from './plants.js';

const ROAD = [[CART.x, CART.z], [2.2, 1.35], [3.9, 0.7], [4.95, -1.2], [5.3, -3.4], [GATE.x, -5.4], [GATE.x, -7.4], [GATE.x + 0.5, -7.75]];
export const LOAD = 14.5;      // seconds of picking before the cart sets off
export const ROLL = 9.5;
const LIDS = ['#c9a227', '#b0533d', '#3d6ea5', '#5d8a4a', '#e6dcc4'];

export class Harvest {
  constructor(nodes) {
    this.group = new Group();
    const r = dice(61);
    this.cart = new Group();
    const body = nodes.cart;
    this.wheels = [-1, 1].map((k) => { const o = nodes.cart_wheel.clone(); o.position.set(-0.15, 0.435, k * 0.66); return o; });
    this.cart.add(body, ...this.wheels);
    this.cart.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    this.group.add(this.cart);
    this.matrix = new Matrix4();
    // Places in the heap, low ones first, none exactly in line.
    this.slots = [];
    for (let layer = 0; layer < 5; layer++) {
      const nx = 8 - layer, nz = 5 - Math.floor(layer / 2);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.slots.push({ ride: true, p: new Vector3(((i + 0.5) / nx - 0.5) * (1.5 - layer * 0.17) + r.range(-0.05, 0.05), 0.6 + layer * 0.105 + r.range(-0.02, 0.02), ((j + 0.5) / nz - 0.5) * (0.82 - layer * 0.08) + r.range(-0.04, 0.04)) });
    }
    this.jolt = 0;
    this.joltV = 0;
    this.lengths = ROAD.slice(1).map((p, i) => Math.hypot(p[0] - ROAD[i][0], p[1] - ROAD[i][1]));
    this.total = this.lengths.reduce((a, b) => a + b, 0);
    this.a = CART.a;

    this.jars = new Group();
    this.jars.position.set(SHELF.x, 0, SHELF.z);
    this.group.add(this.jars);
    this.nodes = nodes;
    this.pop = 9;
  }

  at(d) {
    let i = 0;
    while (i < this.lengths.length - 1 && d > this.lengths[i]) d -= this.lengths[i++];
    const f = clamp(d / this.lengths[i]);
    return [ROAD[i][0] + (ROAD[i + 1][0] - ROAD[i][0]) * f, ROAD[i][1] + (ROAD[i + 1][1] - ROAD[i][1]) * f];
  }

  /** One jar for each harvest home, newest last. */
  shelve(jars, fresh) {
    this.jars.clear();
    jars.slice(-24).forEach((j, i) => {
      const r = dice(i * 13 + 3);
      const o = new Group();
      const t = THEMES[j.theme] ?? THEMES.vegetables;
      const fill = this.nodes.jar_fill.clone(), lid = this.nodes.jar_lid.clone(), glass = this.nodes.jar.clone();
      const paint = (n, c) => n.traverse((x) => { if (x.isMesh) { x.material = x.material.clone(); x.material.color = new Color(c); x.castShadow = true; } });
      paint(fill, t.tree.ripe);
      paint(lid, r.pick(LIDS));
      o.add(fill, lid, glass);
      o.position.set(((i % 8) - 3.5) * 0.285 + r.range(-0.02, 0.02), 0.447 + Math.floor(i / 8) * 0.5, 0.125 + r.range(-0.02, 0.02));
      o.rotation.y = r.range(0, 6.3);
      o.scale.setScalar(r.range(1.05, 1.28));
      this.jars.add(o);
      if (fresh && i === Math.min(jars.length, 24) - 1) { this.newest = o; this.k = o.scale.x; this.pop = 0; o.scale.setScalar(1e-3); }
    });
  }

  thump() {
    this.joltV += 0.5;
  }

  /** `t`: seconds into the harvest, or -1 when there is none. */
  update(dt, t) {
    this.joltV += (-this.jolt * 160 - this.joltV * 9) * dt;
    this.jolt += this.joltV * dt;
    const f = t < 0 ? 0 : clamp((t - LOAD) / ROLL);
    // It takes some starting, and some stopping.
    const d = smooth(f) * this.total;
    const [x, z] = this.at(d), [nx, nz] = this.at(Math.min(this.total, d + 0.55));
    const want = f > 0 && Math.hypot(nx - x, nz - z) > 0.05 ? Math.atan2(-(nz - z), nx - x) : f > 0.5 ? this.a : CART.a;
    if (t < 0 || t > LOAD + ROLL + 1) this.a = t < 0 ? CART.a : want;
    else this.a += turn(this.a, want) * (1 - Math.exp(-3.4 * dt));
    const rough = f > 0 && f < 1 ? Math.sin(d * 9) * 0.012 + Math.sin(d * 14.3) * 0.009 : 0;
    this.cart.position.set(x, rough + this.jolt * -0.05, z);
    this.cart.rotation.set(rough * 1.5, this.a, rough * 1.2 + this.jolt * 0.03, 'YXZ');
    this.wheels.forEach((w, i) => (w.rotation.z = -(d * (1 + (i ? 0.03 : -0.03))) / 0.435 + i));
    this.cart.updateMatrixWorld(true);
    this.matrix.copy(this.cart.matrixWorld);
    this.pop += dt;
    if (this.newest && this.pop < 2) this.newest.scale.setScalar(this.k * span(this.pop, 0, 0.35) * (1 + 0.35 * Math.sin(this.pop * 14) * Math.exp(-this.pop * 4)));
    return f > 0.35 && f < 1 ? 1 : 0;
  }
}
