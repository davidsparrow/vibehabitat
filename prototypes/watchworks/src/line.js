// The line: pallets index round a stadium one pitch at a time, and every station does its one job
// in the pause. "Everything just fits, over and over."
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Points, PointsMaterial, Quaternion, Vector3 } from 'three';

// The same numbers as blender/build.py.
const L = 4.2;
const R = 5.6;
export const SLOTS = 32;
const PERIM = 4 * L + 2 * Math.PI * R;
const PITCH = PERIM / SLOTS;
const BELT_TOP = 0.58;

/** Where the belt is at distance s from the back middle: position and heading (about Y). */
export function beltAt(s, out) {
  s = ((s % PERIM) + PERIM) % PERIM;
  let a;
  if (s < L) return out.set(-s, 0, -R), Math.PI;
  s -= L;
  if (s < Math.PI * R) {
    a = Math.PI / 2 + s / R;
    return out.set(-L + R * Math.cos(a), 0, -R * Math.sin(a)), a + Math.PI / 2;
  }
  s -= Math.PI * R;
  if (s < 2 * L) return out.set(-L + s, 0, R), 0;
  s -= 2 * L;
  if (s < Math.PI * R) {
    a = -Math.PI / 2 + s / R;
    return out.set(L + R * Math.cos(a), 0, -R * Math.sin(a)), a + Math.PI / 2;
  }
  s -= Math.PI * R;
  return out.set(L - s, 0, -R), Math.PI;
}

// Which slot adds which part. Slots 30 to 2 are inside the gatehouse, where a pallet starts over.
const ADDS = { w_case: 5, w_movement: 8, w_dial: 14, w_hands: 17, w_glass: 20, w_box: 26 };
const PRESSES = [
  { slot: 5, part: 'w_case', drop: 0.17 },
  { slot: 20, part: 'w_glass', drop: 0.21 },
  { slot: 26, part: 'w_box', drop: 0.5 },
];
const ARMS = [
  { slot: 8, part: 'w_movement', drop: 0.13 },
  { slot: 14, part: 'w_dial', drop: 0.16 },
  { slot: 17, part: 'w_hands', drop: 0.18 },
];
const WELD = 11;
const SCAN = 23;
const REJECT = 24;
const MOVE = 0.42; // the share of a step the belt spends moving
const PLACE = 0.72; // when in a step a part is let go

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => ((x = clamp01(x)), x * x * x * (x * (x * 6 - 15) + 10));
const span = (f, a, b) => smooth((f - a) / (b - a));

const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const p = new Vector3();
const q = new Quaternion();
const m4 = new Matrix4();

/** One instanced mesh per material of a modelled part, all sharing one matrix buffer. */
function instanced(node, count, parent, shadow = true) {
  let first;
  node.updateWorldMatrix(true, true);
  const inv = node.matrixWorld.clone().invert();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld));
    const im = new InstancedMesh(geo, o.material, count);
    if (first) im.instanceMatrix = first.instanceMatrix;
    else im.instanceMatrix.setUsage(DynamicDrawUsage);
    im.frustumCulled = false;
    im.castShadow = shadow && !o.material.transparent;
    im.receiveShadow = true;
    parent.add(im);
    first ??= im;
  });
  return first;
}

class Arm {
  constructor(nodes, spec, parent) {
    this.spec = spec;
    this.root = new Group();
    const heading = beltAt(spec.slot * PITCH, p);
    // Inside the belt: 90 degrees left of the way it runs.
    const inward = new Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    const along = new Vector3(Math.cos(heading), 0, -Math.sin(heading));
    this.place = p.clone().setY(BELT_TOP);
    this.pick = p.clone().addScaledVector(inward, 1.25).addScaledVector(along, 1.0).setY(0.66);
    this.root.position.copy(p).addScaledVector(inward, 1.28);
    const take = (name) => {
      const o = nodes[name].clone();
      o.position.set(0, 0, 0);
      o.traverse((c) => {
        if (c.isMesh) c.castShadow = c.receiveShadow = true;
        // Each arm's ring is its own light: it takes the colour of the agent that has the arm.
        if (c.isMesh && c.material.name === 'ledrole') this.ring = c.material = c.material.clone();
      });
      return o;
    };
    this.turret = take('arm_turret');
    this.lower = take('arm_lower');
    this.upper = take('arm_upper');
    this.grip = take('arm_grip');
    this.turret.position.y = 0.54;
    this.lower.position.y = 0.4;
    this.upper.position.x = 1;
    this.grip.position.x = 1;
    this.upper.add(this.grip);
    this.lower.add(this.upper);
    this.turret.add(this.lower);
    this.root.add(take('arm_base'), this.turret);
    parent.add(this.root);
    this.tip = new Vector3();
    this.glow = 0;
  }

  /** Swings from the feeder to the belt and back; returns whether it holds a part. */
  pose(f) {
    // Over the belt from MOVE to the place, at the feeder round the end of a step.
    const over = f < 0.5 ? span(f, 0.12, 0.5) : 1 - span(f, 0.8, 1.02);
    const yawPick = this.yaw(this.pick);
    let d = this.yaw(this.place) - yawPick;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const yaw = yawPick + d * over;
    const reach = this.flat(this.pick) * (1 - over) + this.flat(this.place) * over;
    const dipPlace = span(f, 0.52, 0.68) * (1 - span(f, 0.74, 0.84));
    const dipPick = 1 - span(f, 0.02, 0.12) + span(f, 0.93, 1);
    const low = over > 0.5 ? this.place.y + this.spec.drop : this.pick.y + 0.12;
    const y = low + 0.62 - 0.6 * Math.max(over > 0.98 ? dipPlace : 0, over < 0.02 ? dipPick : 0);
    this.solve(yaw, reach, y + 0.36);
    this.tip.set(this.root.position.x + Math.cos(yaw) * reach, y - this.spec.drop, this.root.position.z - Math.sin(yaw) * reach);
    return f > 0.03 && f < PLACE;
  }

  yaw(t) {
    return Math.atan2(-(t.z - this.root.position.z), t.x - this.root.position.x);
  }
  flat(t) {
    return Math.hypot(t.x - this.root.position.x, t.z - this.root.position.z);
  }

  /** Two links of length 1: the law of cosines, elbow up, gripper kept plumb. */
  solve(yaw, x, y) {
    const dy = y - 0.94;
    const d = Math.min(1.995, Math.hypot(x, dy));
    const half = Math.acos(d / 2);
    const lower = Math.atan2(dy, x) + half;
    this.turret.rotation.y = yaw;
    this.lower.rotation.z = lower;
    this.upper.rotation.z = -2 * half;
    this.grip.rotation.z = 2 * half - lower;
  }
}

export class Line {
  constructor(nodes, materials) {
    this.group = new Group();
    this.materials = materials;
    this.step = 0;
    this.f = 0.6;
    this.bad = new Set();
    this.parts = {};
    // One instance per pallet, and one more in the hand of the station that adds the part.
    for (const name of ['w_pallet', ...Object.keys(ADDS)]) this.parts[name] = instanced(nodes[name], SLOTS + 1, this.group);
    this.slatCount = 208;
    this.slats = instanced(nodes.belt_slat, this.slatCount, this.group, false);
    this.rams = PRESSES.map((spec) => {
      const o = nodes.press_ram.clone();
      const heading = beltAt(spec.slot * PITCH, p);
      o.position.copy(p);
      o.rotation.y = heading;
      o.traverse((c) => c.isMesh && (c.castShadow = true));
      this.group.add(o);
      return { ...spec, o };
    });
    this.arms = ARMS.map((spec) => new Arm(nodes, spec, this.group));

    this.weldAt = new Vector3();
    beltAt(WELD * PITCH, this.weldAt);
    this.weldAt.y = BELT_TOP + 0.13;
    this.beam = new Mesh(new CylinderGeometry(0.012, 0.012, 0.6, 8), new MeshBasicMaterial({ color: new Color(1.5, 5, 9), transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.beam.position.copy(this.weldAt).y += 0.3;
    this.group.add(this.beam);
    this.sparks = Array.from({ length: 90 }, () => ({ life: 0, p: new Vector3(), v: new Vector3() }));
    this.sparkGeo = new BufferGeometry();
    this.sparkGeo.setAttribute('position', new BufferAttribute(new Float32Array(90 * 3), 3).setUsage(DynamicDrawUsage));
    this.sparkGeo.setAttribute('color', new BufferAttribute(new Float32Array(90 * 3), 3).setUsage(DynamicDrawUsage));
    const pts = new Points(this.sparkGeo, new PointsMaterial({ size: 0.055, vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false }));
    pts.frustumCulled = false;
    this.group.add(pts);
    this.scanGlow = 0;
    this.time = 0;
  }

  /** `s`: v (line speed, 0 to 1), problems, verifying, sparks (0 to 1), crew (ring colours), beats (arms to flash). */
  update(dt, s) {
    this.time += dt;
    this.f += (dt * s.v) / 2.7;
    while (this.f >= 1) {
      this.f -= 1;
      this.step++;
    }
    const { f, step } = this;
    const e = span(f, 0, MOVE);
    // What is on the pallet that came to rest at `slot` this step, once the station has acted.
    const has = (name, slot) => slot > ADDS[name] || (slot === ADDS[name] && f >= PLACE);

    for (let j = 0; j < SLOTS; j++) {
      const slot = (j + step) % SLOTS;
      const heading = beltAt((slot - 1 + e) * PITCH, p);
      if (slot === 0) this.bad.delete(j);
      if (slot === SCAN && f > 0.6 && f < 0.7 && s.problems) this.bad.add(j);
      p.y = BELT_TOP;
      q.setFromAxisAngle(UP, heading);
      this.parts.w_pallet.setMatrixAt(j, m4.compose(p, q, ONE));
      // A bad watch is tossed over the rail into the bin; its pallet goes on empty.
      const bad = this.bad.has(j);
      let gone = bad && slot > REJECT;
      if (bad && slot === REJECT) {
        const t = clamp01((f - 0.5) / 0.4);
        gone = t >= 1;
        const out = 1.55 * t;
        p.x += Math.sin(heading) * out;
        p.z += Math.cos(heading) * out;
        p.y += Math.sin(t * Math.PI) * 0.9 - 0.25 * t;
        q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), t * 5));
      }
      m4.compose(p, q, ONE);
      const boxed = has('w_box', slot);
      for (const name in ADDS) {
        const show = !gone && has(name, slot) && (name === 'w_box' || !boxed);
        this.parts[name].setMatrixAt(j, show ? m4 : HIDDEN);
      }
    }

    for (const r of this.rams) {
      const down = span(f, 0.46, 0.7) * (1 - span(f, 0.76, 0.98));
      r.o.position.y = BELT_TOP + r.drop + 0.95 * (1 - down);
      const heading = beltAt(r.slot * PITCH, p);
      p.y = r.o.position.y - r.drop;
      q.setFromAxisAngle(UP, heading);
      const j = (((r.slot - step) % SLOTS) + SLOTS) % SLOTS;
      const holds = f > 0.05 && f < PLACE && !(r.slot > REJECT && this.bad.has(j));
      this.parts[r.part].setMatrixAt(SLOTS, holds ? m4.compose(p, q, ONE) : HIDDEN);
    }
    this.arms.forEach((a, i) => {
      const holds = a.pose(f);
      q.setFromAxisAngle(UP, beltAt(a.spec.slot * PITCH, p));
      this.parts[a.spec.part].setMatrixAt(SLOTS, holds ? m4.compose(a.tip, q, ONE) : HIDDEN);
      const agent = s.crew[i];
      if (s.beats.has(i)) a.glow = 1;
      a.glow = Math.max(0, a.glow - dt * 1.4);
      if (agent) a.ring.emissive.set(agent.color);
      a.ring.emissiveIntensity += ((agent ? (agent.working ? 2.4 : 0.8) : 0.05) + a.glow * 6 - a.ring.emissiveIntensity) * Math.min(1, dt * 10);
    });
    for (const im of Object.values(this.parts)) im.instanceMatrix.needsUpdate = true;

    const gap = PERIM / this.slatCount;
    const off = (step + e) * PITCH;
    for (let i = 0; i < this.slatCount; i++) {
      const h = beltAt(i * gap + (off % gap), p);
      p.y = 0.54;
      this.slats.setMatrixAt(i, m4.compose(p, q.setFromAxisAngle(UP, h), ONE));
    }
    this.slats.instanceMatrix.needsUpdate = true;

    this.weld(dt, f > 0.5 && f < 0.86 && s.v > 0.02, s.sparks);
    // The scanner: a slow breath while tests run, red as it finds a bad one.
    const bad = this.bad.has((((SCAN - step) % SLOTS) + SLOTS) % SLOTS) && f > 0.5;
    const want = bad ? 4 : s.verifying ? 3.2 + Math.sin(this.time * 2.4) : 0.35;
    this.scanGlow += (want - this.scanGlow) * Math.min(1, dt * 5);
    this.materials.scanlight.emissive.set(bad ? 0xff3b30 : 0x59f2b0);
    this.materials.scanlight.emissiveIntensity = this.scanGlow;
  }

  weld(dt, on, rate) {
    this.beam.visible = on;
    this.beam.material.opacity = 0.45 + 0.3 * Math.sin(this.time * 41);
    const pos = this.sparkGeo.attributes.position;
    const col = this.sparkGeo.attributes.color;
    let births = on ? (0.15 + rate) * 90 * dt : 0;
    this.sparks.forEach((k, i) => {
      if (k.life <= 0 && births > Math.random()) {
        births--;
        k.life = 0.35 + Math.random() * 0.5;
        k.p.copy(this.weldAt);
        const a = Math.random() * Math.PI * 2;
        const h = 0.5 + Math.random() * 1.3;
        k.v.set(Math.cos(a) * h, 1.2 + Math.random() * 1.8, Math.sin(a) * h);
      } else if (k.life > 0) {
        k.life -= dt;
        k.v.y -= 6.5 * dt;
        k.p.addScaledVector(k.v, dt);
        if (k.p.y < BELT_TOP && k.v.y < 0) k.v.y *= -0.35;
      }
      const l = Math.max(0, k.life) * 2.2;
      pos.setXYZ(i, k.p.x, k.p.y, k.p.z);
      col.setXYZ(i, l * 5, l * 2.4, l * 0.8);
    });
    pos.needsUpdate = col.needsUpdate = true;
  }
}
