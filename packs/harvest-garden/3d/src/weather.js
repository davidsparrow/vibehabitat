// The shower that passes while tests run, the earth and leaves thrown up by tools, and the rainbow
// when the tests pass. Two clouds of cotton wool, each wandering its own way from bed to bed; every
// drop falls at its own speed and nudges the one plant it lands on.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, RingGeometry, ShaderMaterial, IcosahedronGeometry, Vector3, Euler } from 'three';
import { BEDS, TREE, inBed } from './layout.js';
import { clamp, dice, smooth, toward } from './life.js';

const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), e = new Euler(), col = new Color(), Y = new Vector3(0, 1, 0), v = new Vector3();
const NONE = new Matrix4().makeScale(0, 0, 0);
const DROPS = 420, BITS = 150, RINGS = 60, WATER = 130;

export class Weather {
  constructor(nodes) {
    this.group = new Group();
    const r = (this.r = dice(41));
    this.cloudMat = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true });
    this.clouds = [1.0, 0.68].map((size, i) => {
      const o = nodes.cloud.clone();
      const mat = this.cloudMat.clone();
      o.traverse((c) => { if (c.isMesh) { c.material = mat; c.castShadow = true; } });
      o.visible = false;
      this.group.add(o);
      return { o, mat, size, r: 1.75 * size, k: 0, x: 0, z: 0, bed: i ? 4 : 0, stay: 0, speed: i ? 0.62 : 0.85, lag: i ? 1.9 : 0.1, ph: r.range(0, 6), y: i ? 4.35 : 3.7, wait: 0 };
    });

    const line = new CylinderGeometry(0.0055, 0.0085, 0.26, 4, 1, true);
    this.rainMat = new MeshBasicMaterial({ color: 0xd5e6f5, transparent: true, opacity: 0.5, depthWrite: false });
    this.drops = this.many(line, this.rainMat, DROPS);
    this.fall = Array.from({ length: DROPS }, () => ({ y: -1, x: 0, z: 0, v: r.range(5.2, 8.4), wait: r.range(0, 1.3), len: r.range(0.6, 1.35) }));
    this.rings = this.many(new RingGeometry(0.75, 1, 14).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xe5f0fa, transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide }), RINGS);
    this.ring = Array.from({ length: RINGS }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, s: 1 }));
    this.nextRing = 0;

    this.bits = this.many(new IcosahedronGeometry(1, 0), new MeshStandardMaterial({ roughness: 0.95, flatShading: true }), BITS);
    this.bits.castShadow = true;
    this.bit = Array.from({ length: BITS }, () => ({ life: 0, p: new Vector3(), v: new Vector3(), s: 1, a: r.range(0, 6), spin: r.range(-9, 9), rest: 0 }));
    for (let i = 0; i < BITS; i++) this.bits.setColorAt(i, col.set('#5a3d28'));
    this.nextBit = 0;

    this.water = this.many(new IcosahedronGeometry(1, 1), new MeshStandardMaterial({ color: 0xbfe0f2, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.75 }), WATER);
    this.jet = Array.from({ length: WATER }, () => ({ life: 0, p: new Vector3(), v: new Vector3(), s: 1 }));
    this.nextJet = 0;

    // The rainbow: an arc behind the tree.
    const bow = new RingGeometry(6.6, 8.1, 72, 1, 0.12, Math.PI - 0.24);
    this.bow = new Mesh(bow, new ShaderMaterial({
      uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float k; varying vec2 u;
void main(){ float r = (length(u) - 6.6) / 1.5; float a = atan(u.y, u.x) / 3.14159; vec3 c = 0.5 + 0.5 * cos(6.28318 * (r * 0.8 + vec3(0.52, 0.85, 0.15)));
float edge = smoothstep(0.0, 0.25, r) * smoothstep(1.0, 0.75, r); float sweep = smoothstep(0.0, 0.15, k * 1.3 - a) ; float ends = smoothstep(0.04, 0.25, a) * smoothstep(0.96, 0.75, a);
gl_FragColor = vec4(c * edge * sweep * ends * 0.42 * min(1.0, k * 2.0), 1.0); }`,
      transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
    }));
    this.bow.position.set(TREE.x + 0.6, -0.4, -7.6);
    this.bow.visible = false;
    this.group.add(this.bow);
    this.bowT = 99;
  }

  many(geo, mat, n) {
    const im = new InstancedMesh(geo, mat, n);
    im.instanceMatrix.setUsage(DynamicDrawUsage);
    im.frustumCulled = false;
    for (let i = 0; i < n; i++) im.setMatrixAt(i, NONE);
    this.group.add(im);
    return im;
  }

  get wet() {
    return this.clouds.filter((c) => c.k > 0.05);
  }

  /** Things thrown up: `n` bits of a colour from a place, `power` high, leaning `toward`. */
  throw(at, n, color, power, lean = null, size = 1) {
    const r = this.r;
    for (let i = 0; i < n; i++) {
      const b = this.bit[this.nextBit];
      this.bits.setColorAt(this.nextBit, col.set(color).multiplyScalar(r.range(0.75, 1.25)));
      this.nextBit = (this.nextBit + 1) % BITS;
      b.life = r.range(1.2, 3.2);
      b.p.copy(at).add(v.set(r.range(-0.05, 0.05), 0, r.range(-0.05, 0.05)));
      b.v.set(r.range(-0.7, 0.7), r.range(1.2, 2.6), r.range(-0.7, 0.7)).multiplyScalar(power);
      if (lean) b.v.addScaledVector(lean, r.range(0.4, 1.1));
      b.s = r.range(0.013, 0.034) * size;
    }
    this.bits.instanceColor.needsUpdate = true;
  }

  pour(at, dir, dt) {
    const r = this.r;
    this.owed = (this.owed ?? 0) + dt * 46;
    while (this.owed > 1) {
      this.owed--;
      const j = this.jet[this.nextJet];
      this.nextJet = (this.nextJet + 1) % WATER;
      j.life = 1;
      j.p.copy(at).add(v.set(r.range(-0.02, 0.02), r.range(-0.02, 0.02), r.range(-0.02, 0.02)));
      j.v.copy(dir).multiplyScalar(r.range(0.7, 1.25)).add(v.set(r.range(-0.16, 0.16), r.range(0, 0.4), r.range(-0.16, 0.16)));
      j.s = r.range(0.008, 0.016);
    }
  }

  splash(x, y, z, size) {
    const g = this.ring[this.nextRing];
    this.nextRing = (this.nextRing + 1) % RINGS;
    Object.assign(g, { t: 0, life: this.r.range(0.25, 0.5), x, y, z, s: size * this.r.range(0.7, 1.3) });
  }

  rainbow() {
    if (this.bowT > 9) this.bowT = 0;
  }

  /** `w`: { testing, stir, still, beds, light (0 to 1), noRain } */
  update(dt, w) {
    const r = this.r;
    const over = [];
    for (const c of this.clouds) {
      c.wait = w.testing === c.heard ? c.wait - dt : c.lag;
      c.heard = w.testing;
      const want = c.wait <= 0 ? (w.testing ? 1 : 0) : c.on ?? 0;
      if (want && !c.on) { c.bed = clamp(w.bed + (c.size < 1 ? r.int(3) - 1 : 0), 0, 5); const b = BEDS[c.bed]; c.x = b.x - 5 * r.range(0.5, 1); c.z = b.z - 1.5; c.stay = r.range(4, 9); }
      c.on = want;
      c.k = toward(c.k, want, want ? 0.9 : 0.75, dt);
      if (c.k < 0.01 && !want) { c.k = 0; c.o.visible = false; continue; }
      // From bed to bed, staying as long as it likes.
      const b = BEDS[c.bed];
      const d = dt * (w.stir ? 1 : 0);
      c.stay -= d;
      if (c.stay < 0) { c.bed = clamp(c.bed + r.sign(), 0, 5); c.stay = r.range(4, 10); }
      c.x = toward(c.x, b.x + Math.sin(w.time * 0.31 + c.ph) * 0.5, c.speed * 0.8, d);
      c.z = toward(c.z, b.z + Math.cos(w.time * 0.23 + c.ph) * 0.4, c.speed * 0.8, d);
      c.o.visible = true;
      c.o.position.set(c.x, c.y + Math.sin(w.time * 0.7 + c.ph) * 0.07, c.z);
      const puff = 1 + Math.sin(w.time * 0.9 + c.ph) * 0.02;
      c.o.scale.set(c.size * puff * (0.4 + 0.6 * c.k), c.size * (0.95 / puff) * (0.4 + 0.6 * c.k), c.size * (0.4 + 0.6 * c.k));
      c.o.rotation.y = Math.sin(w.time * 0.11 + c.ph) * 0.35;
      c.mat.opacity = smooth(c.k * 1.4);
      c.mat.color.setRGB(0.62, 0.66, 0.73).lerp(col.setRGB(1, 1, 1), 1 - c.k * 0.8);
      over.push(c);
    }
    const rain = w.noRain ? [] : over.filter((c) => c.k > 0.35);

    this.fall.forEach((d, i) => {
      if (d.y < 0) {
        d.wait -= dt * (w.stir && rain.length ? 1 : 0);
        if (d.wait > 0 || !rain.length) { if (d.shown) { this.drops.setMatrixAt(i, NONE); d.shown = false; } return; }
        const c = rain[i % rain.length];
        const a = r.range(0, 6.3), l = Math.sqrt(r()) * c.r * 0.86;
        d.x = c.x + Math.cos(a) * l;
        d.z = c.z + Math.sin(a) * l * 0.62;
        d.y = c.y - 0.2;
        d.wait = r.range(0.02, 0.5);
      }
      d.y -= d.v * dt;
      d.x += 0.35 * dt;
      const plant = d.y < 1.3 && !d.missed ? w.beds.nearest(d.x, d.z, 0.24) : null;
      const top = plant ? 0.33 + plant.high * clamp(plant.age) * 0.85 : inBed(d.x, d.z) >= 0 ? 0.36 : 0.03;
      if (d.y < top) {
        if (plant) plant.stem.push(r.range(-0.35, 0.35), r.range(-0.35, 0.35));
        if (r.chance(0.35)) this.splash(d.x, top + 0.01, d.z, 0.07);
        d.y = -1;
      }
      d.shown = true;
      this.drops.setMatrixAt(i, d.y < 0 ? NONE : m.compose(p.set(d.x, d.y, d.z), q.setFromEuler(e.set(0, 0, 0.05)), s.set(1, d.len, 1)));
    });
    this.drops.instanceMatrix.needsUpdate = true;

    this.ring.forEach((g, i) => {
      if (g.t >= 1) { if (g.shown) { this.rings.setMatrixAt(i, NONE); g.shown = false; } return; }
      g.t += dt / g.life;
      g.shown = true;
      const k = g.s * (0.25 + g.t) * (g.t > 0.8 ? (1 - g.t) * 5 : 1);
      this.rings.setMatrixAt(i, m.compose(p.set(g.x, g.y, g.z), q.identity(), s.setScalar(Math.max(k, 1e-4))));
    });
    this.rings.instanceMatrix.needsUpdate = true;

    this.bit.forEach((b, i) => {
      if (b.life <= 0) { if (b.shown) { this.bits.setMatrixAt(i, NONE); b.shown = false; } return; }
      b.life -= dt;
      b.v.y -= 7.5 * dt;
      b.p.addScaledVector(b.v, dt);
      const floor = inBed(b.p.x, b.p.z) >= 0 ? 0.37 : 0.03;
      if (b.p.y < floor) { b.p.y = floor; b.v.set(b.v.x * 0.3, Math.abs(b.v.y) * 0.22, b.v.z * 0.3); }
      else b.a += b.spin * dt;
      b.shown = true;
      this.bits.setMatrixAt(i, m.compose(b.p, q.setFromEuler(e.set(b.a, b.a * 0.7, 0)), s.setScalar(b.s * clamp(b.life * 3))));
    });
    this.bits.instanceMatrix.needsUpdate = true;

    this.jet.forEach((j, i) => {
      if (j.life <= 0) { if (j.shown) { this.water.setMatrixAt(i, NONE); j.shown = false; } return; }
      j.v.y -= 6.5 * dt;
      j.p.addScaledVector(j.v, dt);
      j.life -= dt;
      const plant = w.beds.nearest(j.p.x, j.p.z, 0.2);
      const top = plant ? 0.36 + plant.high * clamp(plant.age) * 0.5 : inBed(j.p.x, j.p.z) >= 0 ? 0.37 : 0.03;
      if (j.p.y < top) { j.life = 0; if (plant) { plant.stem.push(r.range(-0.12, 0.12), r.range(-0.12, 0.12)); plant.rain = Math.min(1, plant.rain + 0.05); } const b = inBed(j.p.x, j.p.z); if (b >= 0) w.beds.wetness[b] = Math.min(0.8, w.beds.wetness[b] + 0.004); if (r.chance(0.3)) this.splash(j.p.x, top + 0.01, j.p.z, 0.05); }
      j.shown = true;
      const len = Math.min(3, 1 + j.v.length() * 0.6);
      q.setFromUnitVectors(Y, v.copy(j.v).normalize());
      this.water.setMatrixAt(i, m.compose(j.p, q, s.set(j.s, j.s * len, j.s)));
    });
    this.water.instanceMatrix.needsUpdate = true;

    this.bowT += dt;
    this.bow.visible = this.bowT < 9;
    if (this.bow.visible) this.bow.material.uniforms.k.value = clamp(this.bowT / 1.8) * smooth((9 - this.bowT) / 3) * w.light;
    return rain;
  }
}
