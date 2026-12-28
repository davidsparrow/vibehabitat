// Whoever else lives here. Each animal goes about its own business: when the garden goes still they
// find somewhere to settle, one by one, rather than freeze in the air.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, Points, Quaternion, ShaderMaterial, Vector3, Euler } from 'three';
import { BATH, CAT, GATE, HIVES, SHED, TREE, WALL_X, WALL_Z } from './layout.js';
import { Mood, clamp, dice, hump, lerp, smooth, toward, turn } from './life.js';

const m = new Matrix4(), m2 = new Matrix4(), q = new Quaternion(), q2 = new Quaternion(), p = new Vector3(), s = new Vector3(), e = new Euler(), col = new Color();
const NONE = new Matrix4().makeScale(0, 0, 0);
const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

function flock(nodes, mats, names, count, group) {
  const out = {};
  for (const n of names) {
    nodes[n].updateWorldMatrix(true, true);
    const inv = nodes[n].matrixWorld.clone().invert();
    out[n] = [];
    nodes[n].traverse((o) => {
      if (!o.isMesh) return;
      const im = new InstancedMesh(o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), mats[o.material.name] ?? o.material, count);
      im.instanceMatrix.setUsage(DynamicDrawUsage);
      im.castShadow = true;
      im.frustumCulled = false;
      for (let i = 0; i < count; i++) im.setMatrixAt(i, NONE);
      out[n].push(im);
      group.add(im);
    });
  }
  out.put = (n, i, mat) => { for (const im of out[n]) { im.setMatrixAt(i, mat); im.instanceMatrix.needsUpdate = true; } };
  return out;
}

/** Flies from place to place along its own loose curve, and sits a while at each. */
class Flier {
  constructor(r, at) {
    this.r = r;
    this.at = at.clone();
    this.from = at.clone();
    this.to = at.clone();
    this.c1 = at.clone();
    this.c2 = at.clone();
    this.t = 1;
    this.dur = 1;
    this.sit = r.range(0.2, 4);
    this.a = r.range(0, 6.3);
    this.mood = new Mood(r);
    this.flying = 0;
  }
  send(to, speed, high, wild) {
    const r = this.r;
    this.from.copy(this.at);
    this.to.copy(to);
    const d = Math.max(0.3, this.from.distanceTo(to));
    this.dur = d / speed;
    this.t = 0;
    const lift = high * r.range(0.6, 1.4);
    this.c1.copy(this.from).lerp(to, 0.3).add(p.set(r.range(-wild, wild), lift, r.range(-wild, wild)));
    this.c2.copy(this.from).lerp(to, 0.72).add(p.set(r.range(-wild, wild), lift, r.range(-wild, wild)));
  }
  step(dt) {
    if (this.t >= 1) { this.sit -= dt; this.flying = toward(this.flying, 0, 9, dt); return true; }
    this.flying = toward(this.flying, 1, 9, dt);
    this.t = Math.min(1, this.t + dt / this.dur);
    const t = lerp(this.t, smooth(this.t), 0.6), u = 1 - t;
    const was = s.copy(this.at);
    this.at.set(0, 0, 0).addScaledVector(this.from, u * u * u).addScaledVector(this.c1, 3 * u * u * t).addScaledVector(this.c2, 3 * u * t * t).addScaledVector(this.to, t * t * t);
    const dx = this.at.x - was.x, dz = this.at.z - was.z;
    if (Math.hypot(dx, dz) > 1e-4) this.a += turn(this.a, Math.atan2(dx, dz)) * (1 - Math.exp(-8 * dt));
    return false;
  }
}

export class Creatures {
  constructor(nodes, mats) {
    this.group = new Group();
    const r = (this.r = dice(23));
    this.beds = null;

    // Butterflies.
    this.bfly = flock(nodes, mats, ['bfly_body', 'bfly_l', 'bfly_r'], 6, this.group);
    this.flies = Array.from({ length: 6 }, (_, i) => Object.assign(new Flier(dice(100 + i), new Vector3(r.range(-9, 9), 0.6, r.range(-3, 5))), { beat: r.range(8, 14), phase: r.range(0, 6), size: r.range(1.0, 1.5), speed: r.range(0.8, 1.5) }));
    this.flies.forEach((f, i) => { const c = ['#f3a63a', '#f6f1e6', '#7fa8e6', '#e8d45a', '#e37a5a', '#c9a0e0'][i]; for (const n of ['bfly_l', 'bfly_r']) for (const im of this.bfly[n]) im.setColorAt(i, col.set(c)); });

    // Bees, out from the hives and home again.
    this.bee = flock(nodes, mats, ['bee', 'bee_wings'], 9, this.group);
    this.bees = Array.from({ length: 9 }, (_, i) => { const h = HIVES[i % 2]; const home = new Vector3(h.x + Math.sin(h.a) * 0.42, 0.56 * h.s + 0.04, h.z + Math.cos(h.a) * 0.42); return Object.assign(new Flier(dice(200 + i), home), { home, size: r.range(0.95, 1.25), speed: r.range(1.3, 2.2), hum: r.range(18, 30), trips: r.int(3), wob: r.range(0, 6) }); });

    // Robins: two that live here, and up to four that carry messages.
    this.bird = flock(nodes, mats, ['bird', 'wing_l', 'wing_r'], 6, this.group);
    this.perches = [new Vector3(BATH.x + 0.36, 0.86, BATH.z), new Vector3(GATE.x - 1.18, 2.98, GATE.z), new Vector3(SHED.x - 0.5, 2.56, SHED.z), new Vector3(-6.9, 1.88, WALL_Z), new Vector3(2.9, 1.88, WALL_Z), new Vector3(-WALL_X, 1.88, -5.2), new Vector3(-8.9, 0.02, 2.9), new Vector3(8.7, 0.02, 2.2), new Vector3(-0.6, 0.02, 5.6), new Vector3(7.4, 0.02, -4.95)];
    this.robins = [0, 1].map((i) => Object.assign(new Flier(dice(300 + i), this.perches[i ? 6 : 1]), { size: r.range(1.15, 1.4), flap: r.range(0, 6), hop: 0, look: 0, lookTo: 0, next: r.range(0.5, 2) }));
    this.post = [];

    // Beetles: only while something is wrong.
    this.beetle = flock(nodes, mats, ['beetle', 'shell_l', 'shell_r'], 7, this.group);
    this.pests = [];
    this.pestSlots = Array.from({ length: 7 }, (_, i) => i);

    // The cat.
    const cat = (this.cat = new Group());
    const get = (n) => { const o = nodes[n]; o.traverse((c) => c.isMesh && (c.castShadow = c.receiveShadow = true)); return o; };
    this.catBody = get('cat_body');
    this.catHead = new Group();
    this.catHead.add(get('cat_head'));
    this.ears = [-1, 1].map((k) => { const o = nodes.cat_ear.clone(); o.position.set(k * 0.085, 0.085, -0.01); o.rotation.z = -k * 0.3; this.catHead.add(o); return { o, k, next: r.range(1, 6), f: 9 }; });
    this.catHead.position.set(-0.31, 0.12, 0.09);
    this.catHead.rotation.set(0.16, -0.25, 0.2);
    this.tail = get('cat_tail1');
    this.tail2 = get('cat_tail2');
    this.tail2.position.set(0, -0.29, 0.05);
    this.tail.add(this.tail2);
    this.tail.position.set(0.27, 0.11, 0.12);
    this.tail.rotation.x = -0.32;            // out over the coping, then down
    cat.add(this.catBody, this.catHead, this.tail);
    cat.position.set(CAT.x, CAT.y, CAT.z + 0.05);
    cat.scale.setScalar(1.12);
    this.group.add(cat);
    this.catMood = new Mood(r);
    this.catT = 0;
    this.flick = { next: 2, t: 9 };

    this.snail = nodes.snail;
    this.snail.scale.setScalar(1.2);
    this.group.add(this.snail);
    this.snailX = -2.5;
    this.snailMood = new Mood(r);

    // Petals and leaves coming down off the tree, each tumbling its own way.
    const pg = new PlaneGeometry(0.09, 0.075, 2, 1);
    const pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setZ(i, Math.abs(pp.getX(i)) * 0.4);
    pg.computeVertexNormals();
    this.petals = new InstancedMesh(pg, new MeshStandardMaterial({ side: DoubleSide, roughness: 0.8 }), 90);
    this.petals.instanceMatrix.setUsage(DynamicDrawUsage);
    this.petals.frustumCulled = false;
    this.drift = Array.from({ length: 90 }, (_, i) => ({ r: dice(500 + i), y: -1, rest: r.range(0, 30), x: 0, z: 0, spin: r.range(1, 4.5), rock: r.range(1.2, 3.4), wide: r.range(0.15, 0.6), fall: r.range(0.28, 0.62), ph: r.range(0, 6.3), size: r.range(0.5, 0.95) }));
    for (let i = 0; i < 90; i++) { this.petals.setMatrixAt(i, NONE); this.petals.setColorAt(i, col.set('#ffffff')); }
    this.group.add(this.petals);

    this.fireflies();
  }

  /** Night: each firefly wanders and blinks to its own code. */
  fireflies() {
    const n = 70;
    const r = this.r;
    const pos = new Float32Array(n * 3), own = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      pos.set([r.range(-10.5, 10.5), r.range(0.4, 3.2), r.range(-5.8, 6.8)], i * 3);
      own.set([r.range(0, 60), r.range(0.55, 1.7), r.range(0.3, 1), r.range(0, 1)], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('own', new BufferAttribute(own, 4));
    this.fly = new Points(g, new ShaderMaterial({
      uniforms: { t: { value: 0 }, k: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute vec4 own; uniform float t; uniform float px; varying float b;
void main(){ float q = t * own.y + own.x; vec3 p = position + vec3(sin(q * 0.31 + own.x) * 0.9, sin(q * 0.47 + own.x * 2.0) * 0.35, cos(q * 0.27 + own.x * 1.3) * 0.8);
float c = fract(q * 0.16 + own.w); b = smoothstep(0.0, 0.08, c) * smoothstep(0.34 * own.z + 0.12, 0.1, c); b *= own.w > 0.7 ? step(0.5, fract(c * 14.0)) * 0.6 + 0.4 : 1.0;
vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = px * 190.0 / -v.z; }`,
      fragmentShader: 'uniform float k; varying float b; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.86, 0.35) * (a * a * 0.6 + smoothstep(0.3, 0.0, d) * 5.0) * b * k, 1.0); }',
      transparent: true, blending: AdditiveBlending, depthWrite: false,
    }));
    this.fly.frustumCulled = false;
    this.group.add(this.fly);
  }

  dress(theme, night) {
    this.night = night;
    this.fly.visible = night;
    const c = new Color(theme.tree.petals);
    for (let i = 0; i < 90; i++) this.petals.setColorAt(i, col.copy(c).multiplyScalar(this.drift[i].r.range(0.86, 1.06)));
    this.petals.instanceColor.needsUpdate = true;
  }

  /** A robin with something for this gardener: in, a pause on the hand, away. */
  messenger(g) {
    if (this.post.length >= 4 || this.post.some((b) => b.g === g)) return;
    const slot = [2, 3, 4, 5].find((i) => !this.post.some((b) => b.slot === i));
    const r = g.r;
    const side = r.sign();
    const f = new Flier(r, new Vector3(g.x + side * r.range(4, 7), r.range(4.5, 6.5), g.z + r.range(-5, -2)));
    this.post.push(Object.assign(f, { g, slot, side, stage: 0, size: r.range(0.95, 1.2), flap: r.range(0, 6), look: 0, hold: r.range(0.8, 1.5), t2: 0 }));
  }

  update(dt, w) {
    const { stir, beds, wind, time } = w;
    const r = this.r;
    const blooms = beds.plants.filter((o) => o.age > 0.6);
    const flower = (rr, out) => {
      if (!blooms.length) return out.copy(this.perches[rr.int(this.perches.length)]);
      const o = rr.pick(blooms);
      return out.set(o.x + o.stem.x * 0.4 + rr.range(-0.1, 0.1), 0.33 + o.high * clamp(o.age) * 0.97, o.z + o.stem.z * 0.4 + rr.range(-0.1, 0.1));
    };

    const wake = clamp((w.progress - 0.06) / 0.2) * (this.night ? 0.5 : 1);
    this.flies.forEach((f, i) => {
      const k = f.mood.update(dt, stir);
      const show = clamp(wake * 6 - i);
      // Told to stop, it finishes the flight it is on, and then sits.
      const d = f.t < 1 ? dt : dt * k;
      if (f.step(d) && f.sit <= 0 && stir) { f.send(flower(f.r, p.clone()), f.speed, 0.9, 1.3); f.sit = f.r.range(1.2, 7); }
      const open = f.flying > 0.3 ? Math.sin((f.phase += d * f.beat * (1 + 0.3 * Math.sin(time * 1.3 + i))) * 2) * 1.05 + 0.15 : 0.55 + 0.75 * Math.sin((f.phase += d * 0.9));
      const y = f.at.y + f.flying * Math.sin(f.phase * 2 + 1.5) * 0.045 + 0.03;
      m.compose(p.set(f.at.x, y, f.at.z), q.setFromEuler(e.set(0.25 * f.flying, f.a, 0, 'YXZ')), s.setScalar(f.size * show + 1e-4));
      this.bfly.put('bfly_body', i, m);
      for (const [n, k2] of [['bfly_l', 1], ['bfly_r', -1]]) this.bfly.put(n, i, m2.copy(m).multiply(new Matrix4().makeRotationZ(k2 * open * -1)));
    });

    this.bees.forEach((b, i) => {
      const k = b.mood.update(dt, stir && !w.rain);
      const show = clamp(wake * 5 - i * 0.4) * (this.night ? 0 : 1);
      const d = b.t < 1 ? dt : dt * k;
      if (b.step(d) && b.sit <= 0) {
        const away = stir && !w.rain;
        if (away && b.trips-- > 0) b.send(flower(b.r, p.clone()), b.speed, 0.5, 0.7);
        else if (b.at.distanceTo(b.home) > 0.1) { b.send(b.home, b.speed * 1.2, 0.8, 0.8); b.trips = 1 + b.r.int(4); }
        else if (away) b.trips = 1 + b.r.int(4);
        b.sit = b.r.range(0.7, 3.5);
      }
      const home = b.t >= 1 && b.at.distanceTo(b.home) < 0.1 ? 0 : 1;
      b.in = toward(b.in ?? 0, home, 8, dt);
      const j = b.flying * 0.05;
      m.compose(p.set(b.at.x + Math.sin(time * 9 + b.wob) * j, b.at.y + 0.05 + Math.sin(time * 13 + b.wob * 2) * j, b.at.z + Math.cos(time * 11 + b.wob) * j), q.setFromEuler(e.set(0.15, b.a, 0)), s.setScalar(b.size * show * b.in + 1e-4));
      this.bee.put('bee', i, m);
      this.bee.put('bee_wings', i, m2.copy(m).multiply(new Matrix4().makeScale(1, 1, b.flying > 0.2 && Math.sin(time * b.hum * 6) > 0 ? 0.45 : 1)));
    });

    const bird = (b, i, size, tilt = 0) => {
      const f = b.flying;
      b.flap += dt * (f > 0.3 ? 26 : 0);
      const wing = f > 0.3 ? Math.sin(b.flap) * 1.05 * f : -1.15;
      m.compose(p.set(b.at.x, b.at.y + 0.1 * size + f * Math.sin(b.flap) * -0.025 + Math.abs(Math.sin((b.hop ?? 0) * Math.PI)) * 0.09, b.at.z), q.setFromEuler(e.set(lerp(-0.18, 0.08, f) + tilt, b.a + (b.look ?? 0) * (1 - f), 0, 'YXZ')), s.setScalar(size));
      this.bird.put('bird', i, m);
      for (const [n, k] of [['wing_l', -1], ['wing_r', 1]]) this.bird.put(n, i, m2.copy(m).multiply(new Matrix4().compose(p.set(k * 0.062, 0.035, 0.01), q2.setFromAxisAngle(Z, k * wing), s.set(1, 1, 1))));
    };
    this.robins.forEach((b, i) => {
      const k = b.mood.update(dt, stir);
      const d = b.t < 1 ? dt : dt * k;
      if (b.step(d)) {
        // Hops, looks, looks again, pecks.
        b.next -= d;
        if (b.next < 0) { b.next = b.r.range(0.35, 2.8); b.lookTo = b.r.range(-0.9, 0.9); if (b.r.chance(0.4)) b.hopT = 0; b.peck = b.r.chance(0.3) && b.at.y < 0.1 ? 1 : 0; }
        if (b.hopT !== undefined && b.hopT < 1) { b.hopT = Math.min(1, b.hopT + d * 5.5); b.hop = b.hopT; if (b.at.y < 0.1) { b.at.x += Math.sin(b.a) * d * 0.5; b.at.z += Math.cos(b.a) * d * 0.5; } }
        b.look = toward(b.look, b.lookTo, 14, d);
        b.tilt = toward(b.tilt ?? 0, b.peck ? 0.75 : 0, 12, d);
        const scared = w.people.some((g) => Math.hypot(g.x - b.at.x, g.z - b.at.z) < 0.9) && b.at.y < 1;
        if (stir && (b.sit <= 0 || scared)) { b.send(b.r.pick(this.perches.filter((x) => x.distanceTo(b.at) > 1 && !this.robins.some((o) => o !== b && o.to.distanceTo(x) < 0.5))), b.r.range(3.2, 4.6), 1.1, 1); b.sit = b.r.range(5, 19); b.tilt = b.peck = 0; }
      }
      bird(b, i, b.size, b.tilt ?? 0);
    });
    for (const b of this.post) {
      b.t2 += dt;
      const hand = p.copy(b.g.handAt ?? s.set(b.g.x, 1, b.g.z)).clone();
      if (b.stage === 0) { b.send(hand, 4.6, 0.2, 0.9); b.stage = 1; }
      if (b.stage === 1) { b.to.copy(hand); if (b.step(dt)) { b.stage = 2; b.sit = b.hold; } }
      else if (b.stage === 2) { b.at.copy(hand); b.flying = toward(b.flying, 0, 9, dt); b.look = Math.sin(b.t2 * 5) * 0.4; b.sit -= stir ? dt : dt * 0.6; if (b.sit <= 0 || b.g.moveName !== 'perch') { b.stage = 3; b.send(new Vector3(hand.x - b.side * b.r.range(4, 7), b.r.range(5.5, 7), hand.z - b.r.range(2, 6)), 5, 0.4, 1); } }
      else if (b.stage === 3 && b.step(dt)) b.stage = 4;
      const k = b.stage === 1 ? clamp(b.t * 5) : b.stage === 3 ? clamp((1 - b.t) * 4) : b.stage === 4 ? 0 : 1;
      bird(b, b.slot, b.size * k + 1e-4);
    }
    this.post = this.post.filter((b) => b.stage < 4);

    this.beetles(dt, w);

    // The cat breathes, twitches an ear, flicks its tail. That is all it does.
    const ck = this.catMood.update(dt, stir);
    const cd = dt * ck;
    this.catT += cd;
    const br = Math.sin(this.catT * 1.35);
    this.catBody.scale.set(1 + br * 0.012, 1 + br * 0.035, 1 + br * 0.02);
    this.catHead.position.y = 0.12 + br * 0.006;
    for (const x of this.ears) { x.next -= cd; x.f += cd; if (x.next < 0) { x.next = r.range(2.5, 9); x.f = 0; } x.o.rotation.x = hump(x.f, 0, 0.06, 0.08, 0.22) * -0.5; x.o.rotation.z = -x.k * (0.3 + hump(x.f, 0.1, 0.16, 0.2, 0.34) * 0.5); }
    this.flick.t += cd;
    this.flick.next -= cd;
    if (this.flick.next < 0) { this.flick.next = r.range(3, 11); this.flick.t = 0; }
    const fl = hump(this.flick.t, 0, 0.25, 0.4, 1.0);
    this.tail.rotation.z = Math.sin(this.catT * 0.55) * 0.07 + fl * 0.12;
    this.tail2.rotation.z = Math.sin(this.catT * 0.55 - 0.9) * 0.2 - fl * Math.sin(this.flick.t * 9) * 0.55;

    const sk = this.snailMood.update(dt, stir);
    this.snailT = (this.snailT ?? 0) + dt * sk;
    this.snailX = -2.6 + 1.4 * Math.sin(this.snailT * 0.013);
    this.snail.position.set(this.snailX, 1.862, WALL_Z + 0.02);
    this.snail.rotation.y = Math.cos(this.snailT * 0.013) > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.snail.scale.z = 1.2 * (1 + Math.sin(this.snailT * 2) * 0.06);

    this.petalsFall(dt, w);
    if (this.fly.visible) { this.flyT = (this.flyT ?? 0) + dt * (stir ? 1 : 0.0); this.fly.material.uniforms.t.value = this.flyT; this.fly.material.uniforms.k.value = toward(this.fly.material.uniforms.k.value, w.dim ? 0.25 : 1, 1, dt); this.fly.material.uniforms.px.value = w.px; }
  }

  /** `w.pests`: how many there should be. They come one by one, and go one by one. */
  beetles(dt, w) {
    const alive = this.pests.filter((b) => !b.going);
    this.pestWait = (this.pestWait ?? 0) - dt;
    const grown = w.beds.plants.filter((o) => o.age > 0.35);
    if (alive.length < w.pests && grown.length && this.pestWait < 0 && this.pestSlots.length) {
      const slot = this.pestSlots.shift();
      const r = dice(700 + slot + Math.floor(w.time * 10));
      const near = grown.filter((o) => o.bed === w.bed || o.bed === w.bed - 1);
      const plant = r.pick(near.length ? near : grown);
      const b = Object.assign(new Flier(r, new Vector3(plant.x + r.sign() * 6, r.range(2.5, 4.5), plant.z + r.range(-4, 1))), { slot, plant, size: r.range(1.05, 1.45), round: r.range(0, 6.3), dir: r.sign(), up: r.range(0.45, 0.9), speed: r.range(0.35, 0.8), next: r.range(0.5, 2), walk: 1, stay: r.range(0, 2.4), landed: false });
      b.send(this.sitAt(b, p.clone()), r.range(2, 3), 0.8, 1.2);
      this.pests.push(b);
      this.pestWait = r.range(0.25, 1.1);
    }
    if (alive.length > w.pests) {
      // The all clear: each takes off when it feels like it.
      for (const b of alive.slice(w.pests)) { b.stay -= dt; if (b.stay < 0 && b.t >= 1) { b.going = true; if (b.landed) { b.plant.pest = Math.max(0, b.plant.pest - 0.5); b.plant.stem.push(b.r.range(-0.6, 0.6), b.r.range(-0.6, 0.6)); } b.send(new Vector3(b.at.x + b.r.sign() * b.r.range(5, 9), b.r.range(4, 7), b.at.z - b.r.range(3, 8)), b.r.range(2.2, 3.6), 0.6, 1.4); } }
    }
    for (const b of this.pests) {
      const k = b.mood.update(dt, w.stir);
      if (b.t < 1) b.step(dt);
      else if (!b.going) {
        if (!b.landed) { b.landed = true; b.plant.pest += 0.5; b.plant.stem.push(b.r.range(-0.8, 0.8), b.r.range(-0.8, 0.8)); }
        b.flying = toward(b.flying, 0, 8, dt);
        const d = dt * k;
        b.next -= d;
        if (b.next < 0) { b.next = b.r.range(0.5, 2.6); b.walk = b.r.chance(0.6) ? b.r.range(0.5, 1.4) : 0; if (b.r.chance(0.3)) b.dir *= -1; }
        b.round += d * b.dir * b.walk * b.speed;
        b.up = clamp(b.up + d * Math.sin(b.round * 1.7) * 0.05 * b.walk, 0.35, 0.95);
        this.sitAt(b, b.at);
        b.a += turn(b.a, Math.atan2(Math.cos(b.round) * b.dir, -Math.sin(b.round) * b.dir)) * (1 - Math.exp(-6 * d));
      }
      const gone = b.going && b.t >= 1;
      const show = b.going ? clamp((1 - b.t) * 3) : clamp(b.t * 5 + (b.landed ? 1 : 0));
      m.compose(p.copy(b.at), q.setFromEuler(e.set(b.flying > 0.3 ? -0.3 : Math.sin(w.time * 11 + b.slot) * 0.03 * b.walk * k, b.a, 0, 'YXZ')), s.setScalar(gone ? 1e-4 : b.size * show + 1e-4));
      this.beetle.put('beetle', b.slot, m);
      const open = b.flying > 0.25 ? 0.95 + 0.25 * Math.sin(w.time * 50 + b.slot) : 0;
      for (const [n, k2] of [['shell_l', -1], ['shell_r', 1]]) this.beetle.put(n, b.slot, m2.copy(m).multiply(new Matrix4().compose(p.set(0, 0, 0), q2.setFromEuler(e.set(-open * 0.5, k2 * open, 0)), s.set(1, 1, 1))));
      if (gone) this.pestSlots.push(b.slot);
      b.gone = gone;
    }
    this.pests = this.pests.filter((b) => !b.gone);
  }

  sitAt(b, out) {
    const o = b.plant;
    const h = o.high * clamp(o.age) * b.up;
    const wide = 0.13 * o.k * (1.2 - b.up * 0.5);
    return out.set(o.x + Math.cos(b.round) * wide + o.stem.x * h * 0.5, 0.35 + h, o.z + Math.sin(b.round) * wide + o.stem.z * h * 0.5);
  }

  petalsFall(dt, w) {
    const air = w.wind.at(TREE.x, TREE.z, (this.air ??= {}));
    let any = false;
    this.drift.forEach((d, i) => {
      if (d.y < 0) {
        // Resting on the grass a while, then its turn again if there is still something to fall.
        d.rest -= dt * (w.stir ? w.petals : 0);
        if (d.rest < 0) { const a = d.r.range(0, 6.3), l = Math.sqrt(d.r()) * 3; d.x = TREE.x + Math.cos(a) * l; d.z = TREE.z + Math.sin(a) * l; d.y = d.r.range(3, 6); d.t = 0; d.rest = d.r.range(6, 40); }
        else return;
      }
      any = true;
      // One in the air comes down even if the garden stops; it does not hang there.
      d.t += dt;
      d.y -= d.fall * dt * (1 + 0.45 * Math.sin(d.t * d.rock * 2 + d.ph));
      d.x += (air.x * 1.1 + Math.cos(d.t * d.rock + d.ph) * d.wide * d.rock * 0.5) * dt;
      d.z += (air.z * 1.1 + Math.sin(d.t * d.rock * 0.8 + d.ph) * d.wide * 0.4) * dt;
      const down = d.y <= 0.02;
      if (down) d.y = -1;
      const k = d.size * clamp(d.t * 2);
      this.petals.setMatrixAt(i, m.compose(p.set(d.x, down ? 0.045 : d.y, d.z), down ? q.setFromEuler(e.set(-Math.PI / 2, 0, d.ph)) : q.setFromEuler(e.set(d.t * d.spin + d.ph, d.t * d.spin * 0.6, Math.sin(d.t * d.rock) * 0.9)), s.setScalar(k)));
    });
    if (any) this.petals.instanceMatrix.needsUpdate = true;
  }
}
