// The great movement on the dais: fifteen pieces hanging in an exploded view, which come home one by
// one as the journey goes on. Wheels turn once they are seated; on arrival the whole thing runs.
import { Group } from 'three';

const TILT = 0.98;
const SCALE = 0.69;
/** How each piece turns once home, in radians a second. Neighbours turn against each other. */
const SPIN = { hero_02_barrel: 0.05, hero_03_center: -0.12, hero_04_third: 0.2, hero_05_fourth: -0.32, hero_10_ratchet: 0.05, hero_11_crownwheel: -0.08 };
const ease = (x) => x * x * (3 - 2 * x);

export class Hero {
  constructor(nodes) {
    this.group = new Group();
    this.group.position.set(0, 3.35, -0.1);
    this.group.rotation.x = TILT;
    this.group.scale.setScalar(SCALE);
    this.parts = Object.keys(nodes)
      .filter((n) => n.startsWith('hero_'))
      .sort()
      .map((name) => {
        const o = nodes[name];
        o.traverse((c) => c.isMesh && (c.castShadow = c.receiveShadow = true));
        this.group.add(o);
        return { name, o, home: 0, lift: 0 };
      });
    this.beat = 0;
    this.escape = 0;
    this.time = 0;
    this.primed = false;
  }

  reset() {
    this.primed = false;
  }

  /** `run`: how lively the pieces that are home are, 0 to 1. */
  update(dt, progress, run) {
    const n = this.parts.length;
    const placed = 1 + Math.floor(progress * (n - 1) + 1e-6);
    this.time += dt * run;
    this.beat += dt * run * 7;
    // The escapement lets the train go one tooth at a time.
    const tick = Math.floor(this.beat / Math.PI);
    this.escape += (tick * ((2 * Math.PI) / 30) - this.escape) * Math.min(1, dt * 22);
    let waiting = 0;
    this.parts.forEach((p, i) => {
      const due = i < placed;
      if (!this.primed) p.home = due ? 1 : 0;
      else if (due) p.home = Math.min(1, p.home + dt / 4.5);
      else p.home = 0;
      const want = due ? 0 : 1.15 + 3.5 * (1 - Math.exp(-0.17 * waiting++));
      if (!due) {
        p.lift = this.primed ? p.lift + (want - p.lift) * Math.min(1, dt * 0.8) : want;
        p.o.position.y = p.lift + Math.sin(this.time * 0.6 + i * 1.7) * 0.03;
      } else p.o.position.y = p.lift * (1 - ease(p.home));
      if (p.name === 'hero_12_balance') p.o.rotation.y = p.home === 1 ? Math.sin(this.beat) * 2.2 : 0;
      else if (p.name === 'hero_13_hairspring') p.o.scale.x = p.o.scale.z = p.home === 1 ? 1 + Math.sin(this.beat) * 0.07 : 1;
      else if (p.name === 'hero_07_pallet') p.o.rotation.y = p.home === 1 ? Math.tanh(Math.sin(this.beat) * 5) * 0.09 : 0;
      else if (p.name === 'hero_06_escape') p.o.rotation.y = -this.escape;
      else if (SPIN[p.name]) p.o.rotation.y = SPIN[p.name] * this.time;
    });
    this.primed = true;
  }
}
