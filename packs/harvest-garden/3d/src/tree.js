// The old tree: bare at the start, then leaf, blossom and fruit as the journey goes on. Each spray
// opens in its own time, and each bough sways at its own pitch.
import { Color, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, PointLight, Quaternion, Vector3 } from 'three';
import data from './tree.json';
import { Growth, uniforms } from './foliage.js';
import { TREE, WALL_X, WALL_Z } from './layout.js';
import { Draught, Mood, Stem, clamp, dice, span, toward } from './life.js';

const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), n = new Vector3(), col = new Color(), UP = new Vector3(0, 1, 0);

function spray(r) {
  const g = new Growth();
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, d = Math.sqrt((i + 0.4) / 15);
    const at = new Vector3(Math.cos(a) * d * 0.21, 0.08 - d * d * 0.1 + r.range(-0.05, 0.05), Math.sin(a) * d * 0.21);
    g.leaf(at, a + r.range(-0.8, 0.8), 0.75 - d * 0.9, { len: r.range(0.17, 0.25), wid: r.range(0.1, 0.13), droop: 0.7, cup: 0.35, segs: 3, color: '#b9b9b9', tip: '#ffffff', rib: '#ffffff' });
  }
  return soft(g.geometry(false), 0.62);
}
function blooms(r) {
  const g = new Growth();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, d = Math.sqrt(i / 7) * 0.24;
    g.flower(new Vector3(Math.cos(a) * d, 0.12 - d * 0.35 + r.range(-0.03, 0.05), Math.sin(a) * d), { petals: 5, len: r.range(0.075, 0.1), wid: 0.085, color: '#f2dada', tip: '#ffffff', eye: '#e8a93c', eyeR: 0.016, open: 0.25, segs: 2, cup: 0.5, pitch: 1.2 - d * 2, yaw: a });
  }
  return soft(g.geometry(false), 0.4);
}
/** Bends a spray's normals toward the way it faces, so the crown shades as one mass with leaves in it. */
function soft(g, k) {
  const a = g.attributes.normal, b = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    n.fromBufferAttribute(a, i);
    if (n.y < 0) n.negate();
    s.fromBufferAttribute(b, i).multiplyScalar(1.6).add(UP).normalize();
    n.lerp(s, k).normalize();
    a.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}

export class Tree {
  constructor(nodes, mats, leafMats) {
    this.group = new Group();
    this.group.position.set(TREE.x, 0, TREE.z);
    nodes.tree.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    this.group.add(nodes.tree);
    const r = dice(19);

    // Leaves of the crown, then ivy on the walls: same leaves, already out, on two boughs that hardly move.
    const ivy = [];
    const patch = (x, z, face, wide, high, count) => {
      for (let i = 0; i < count; i++) {
        const u = r.range(-1, 1), y = r.range(0, 1) ** 1.3 * high * (1 - 0.6 * u * u) + 0.08;
        ivy.push([x + (face ? 0 : u * wide), y, z + (face ? u * wide : 0), face, r.chance(0.5) ? 18 : 19]);
      }
    };
    patch(-10.4, WALL_Z + 0.16, 0, 1.0, 2.1, 46);
    patch(1.7, WALL_Z + 0.16, 0, 1.7, 1.7, 60);
    patch(9.9, WALL_Z + 0.16, 0, 1.2, 2.0, 40);
    patch(-WALL_X + 0.16, -3.6, 1, 1.9, 1.7, 40);
    patch(WALL_X - 0.16, -1.6, -1, 1.7, 1.3, 34);
    const L = data.leaves;
    this.leaves = new InstancedMesh(spray(r), leafMats.leaf, L.length + ivy.length);
    this.leaves.customDepthMaterial = leafMats.leafDepth;
    const al = new Float32Array((L.length + ivy.length) * 4);
    this.shade = [];
    const late = Array.from({ length: data.boughs }, () => r.range(0, 0.45));
    L.forEach(([x, y, z, nx, ny, nz, b], i) => {
      q.setFromUnitVectors(UP, n.set(nx, ny, nz).normalize());
      q.multiply(new Quaternion().setFromAxisAngle(UP, r.range(0, 6.3)));
      this.leaves.setMatrixAt(i, m.compose(p.set(x, y, z), q, s.setScalar(r.range(1.05, 1.6))));
      al.set([b, r(), clamp(late[b] + r.range(0, 0.5)), 0], i * 4);
      // Darker inside and underneath.
      const out = clamp(Math.hypot(x / 3.2, (y - 4.4) / 2.4, z / 3.2));
      this.shade.push([r.int(3), (0.42 + 0.62 * out) * (0.78 + 0.22 * clamp((y - 2.4) / 3)) * r.range(0.86, 1.14)]);
    });
    ivy.forEach(([x, y, z, face, b], k) => {
      const i = L.length + k;
      n.set(face, 0.35, face ? r.range(-0.4, 0.4) : 1).normalize();
      q.setFromUnitVectors(UP, n);
      q.multiply(new Quaternion().setFromAxisAngle(UP, r.range(0, 6.3)));
      this.leaves.setMatrixAt(i, m.compose(p.set(x - TREE.x, y, z - TREE.z), q, s.setScalar(r.range(0.6, 0.95))));
      al.set([b, r(), -1, 0], i * 4);
      this.shade.push([2, r.range(0.55, 0.85)]);
    });
    this.leaves.geometry.setAttribute('aLeaf', new InstancedBufferAttribute(al, 4));

    const B = L.filter((_, i) => i % 2 === 0);
    this.blossom = new InstancedMesh(blooms(r), leafMats.blossom, B.length);
    this.blossom.customDepthMaterial = leafMats.blossomDepth;
    const ab = new Float32Array(B.length * 4);
    B.forEach(([x, y, z, nx, ny, nz, b], i) => {
      n.set(nx, ny, nz).normalize();
      q.setFromUnitVectors(UP, n);
      this.blossom.setMatrixAt(i, m.compose(p.set(x, y, z).addScaledVector(n, 0.16), q, s.setScalar(r.range(1, 1.45))));
      ab.set([b, r(), r.range(0, 0.88), 0], i * 4);
    });
    this.blossom.geometry.setAttribute('aLeaf', new InstancedBufferAttribute(ab, 4));
    for (const o of [this.leaves, this.blossom]) {
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      this.group.add(o);
    }

    this.boughs = Array.from({ length: 20 }, (_, i) => ({ stem: new Stem(r, i < 18 ? 2.2 : 9), mood: new Mood(r), shiver: 0, quiver: r.range(0.7, 1.3), x: 0, z: 0 }));
    for (const [x, , z, , , , b] of L) { const o = this.boughs[b]; o.x += x / 30; o.z += z / 30; }
    this.w = {};

    // Lanterns, each on its own bough. They are how the garden calls you.
    this.lamps = data.lamps.map(([x, y, z, b], i) => {
      const o = new Group();
      const light = nodes.lantern_light.clone();
      const mat = mats.glow.clone();
      light.traverse((c) => c.isMesh && (c.material = mat));
      const body = nodes.lantern.clone();
      body.traverse((c) => c.isMesh && (c.castShadow = true));
      o.add(body, light);
      const cord = r.range(0.25, 0.65);
      o.position.set(x, y, z);
      const k = 1.45;
      o.scale.setScalar(k);
      body.position.y = light.position.y = -cord / k;
      this.group.add(o);
      let glow = null;
      if (i % 3 === 0) {
        glow = new PointLight(0xffa020, 0, 7, 1.7);
        glow.position.set(x, y - cord - 0.4, z + 0.2);
        this.group.add(glow);
      }
      return { o, mat, glow, b, stem: new Stem(r, 0.8), mood: new Mood(r), air: new Draught(r, 0.055), beat: r.range(0, 0.55), pace: r.range(0.94, 1.06), at: new Vector3(x, y, z), cord, on: 0 };
    });

    this.fruit = data.fruit.map(([x, y, z, b]) => ({ at: new Vector3(x, y, z), b, stem: new Stem(r, 0.9), late: r(), mood: new Mood(r), air: new Draught(r, 0.07) }));
    this.p = -1;
  }

  dress(theme) {
    this.theme = theme.tree;
    const pal = theme.tree.leaf.map((c) => new Color(c));
    this.shade.forEach(([k, v], i) => this.leaves.setColorAt(i, col.copy(pal[k]).multiplyScalar(v * 1.25)));
    this.leaves.instanceColor.needsUpdate = true;
    const b = theme.tree.blossom.map((c) => new Color(c));
    for (let i = 0; i < this.blossom.count; i++) this.blossom.setColorAt(i, b[i % b.length]);
    this.blossom.instanceColor.needsUpdate = true;
    this.p = -1;
  }

  fruits(r) {
    return this.fruit.map((f) => ({
      kind: this.theme.fruit,
      ripeColor: this.theme.ripe,
      r: (this.theme.fruit === 'cherry' ? 0.07 : 0.115) * r.range(0.85, 1.15),
      tree: true,
      hook: (out) => { const b = this.boughs[f.b].stem; out.set(TREE.x + f.at.x + b.x * 0.9 + f.stem.x * 0.18, f.at.y - 0.06, TREE.z + f.at.z + b.z * 0.9 + f.stem.z * 0.18); },
      swing: () => f.stem,
      size: () => span(this.p, 0.62 + f.late * 0.14, 0.86 + f.late * 0.1),
      ripeness: () => span(this.p, 0.78 + f.late * 0.12, 0.88 + f.late * 0.11),
      picked: () => { this.boughs[f.b].stem.push(r.range(-0.5, 0.5), r.range(-0.5, 0.5)); },
    }));
  }

  /** `call`: 0 nobody waits, 1 someone waits for you, 2 blocked. `clock` runs even when the garden is still. */
  update(dt, progress, stir, wind, call, clock, lampLevel) {
    this.p = this.p < 0 || progress < this.p - 0.05 ? progress : toward(this.p, progress, 0.6, dt);
    uniforms.uLeafing.value = span(this.p, 0.0, 0.52) * 1.16 + (this.p > 0.52 ? 0.02 : 0);
    const keep = this.theme.keep;
    uniforms.uBlossom.value = this.p < 0.7 || keep ? clamp((this.p - 0.36) / 0.26) * 0.99 : 1 + clamp((this.p - 0.7) / 0.16) * 1.05;
    this.boughs.forEach((b, i) => {
      const k = b.mood.update(dt, stir);
      const w = wind.at(TREE.x + b.x, TREE.z + b.z, this.w);
      b.stem.update(dt, w.x * 0.34 * k, w.z * 0.34 * k, k);
      b.shiver = toward(b.shiver, w.k * 1.5 * b.quiver * k, 2.5, dt);
      uniforms.uBoughs.value[i].set(b.stem.x, -Math.abs(b.stem.x) * 0.25, b.stem.z, b.shiver);
    });
    for (const f of this.fruit) {
      const b = this.boughs[f.b];
      const k = f.mood.update(dt, stir);
      const own = f.air.update(dt, wind.power * k, this.w);
      f.stem.update(dt, (b.stem.x * 1.5 - b.stem.vx * 0.1) * k + own.x, (b.stem.z * 1.5 - b.stem.vz * 0.1) * k + own.z, k);
    }
    const c = call === 2 ? 0xff2418 : call === 1 ? 0xff8c12 : 0xffc06a;
    for (const l of this.lamps) {
      const b = this.boughs[l.b];
      const k = l.mood.update(dt, stir);
      const own = l.air.update(dt, wind.power * k, this.w);
      l.stem.update(dt, b.stem.x * 1.2 * k + own.x, b.stem.z * 1.2 * k + own.z, k);
      l.o.position.set(l.at.x + b.stem.x, l.at.y, l.at.z + b.stem.z);
      l.o.rotation.set(l.stem.z * 0.9, 0, -l.stem.x * 0.9);
      // Called, they catch from one to the next, then each keeps its own slow pulse.
      const want = call ? clamp((clock - (this.calledAt ?? clock)) * 1.6 - l.beat * 2.6) : 0;
      l.on = toward(l.on, want, 5, dt);
      const pulse = 0.55 + 0.45 * Math.sin((clock * l.pace - l.beat) * 4.1);
      l.mat.color.set(0x000000);
      l.mat.emissive.set(c);
      const flame = 1 + 0.1 * Math.sin(clock * 7 * l.pace + l.beat * 40) * k;
      l.mat.emissiveIntensity = lampLevel * 3.2 * flame * (1 - l.on) + l.on * (2.2 + 9 * pulse) + 0.15;
      if (l.glow) {
        l.glow.color.set(c);
        l.glow.intensity = lampLevel * 9 * flame * (1 - l.on) + l.on * (9 + 34 * pulse);
      }
    }
    if (call && !this.calledAt) this.calledAt = clock;
    if (!call) this.calledAt = 0;
  }
}
