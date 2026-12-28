// The gardeners. One per agent, and no two alike: each has a build, a face, a stride, a favourite
// digging tool, a rhythm and little habits, all drawn from its tag. What they do comes from what
// their agent does; how and when they do it is their own.
//
// A body is a pose: where the hips, hands, feet and tool are. Every habit below only says what the
// pose should be at a moment; the body gets there at its own pace, and two-bone arms and legs follow.
import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { GATE, LANE, SEATS, SPOTS, blocked, route } from './layout.js';
import { Mood, clamp, dice, hump, lerp, smooth, span, toward, turn } from './life.js';

export const MAX = 8;
export const BANDS = { copilot: '#e8b04a', nav: '#5b8fd6', eng: '#e0702c', qa: '#9b6bd6', comms: '#2fb39c', ops: '#c9443a', crew: '#e6dcc4' };
const SHIRTS = ['#3d6ea5', '#b0533d', '#d9b45a', '#8a5aa5', '#e4ddcb', '#3f8a8a', '#a34a6b', '#6b7688', '#c97f35', '#7fa3c4'];
const TROUSERS = ['#4a4f63', '#5b4636', '#3f5a57', '#6b5a48', '#434a3e'];
// One apron to a crew: it is how you see who works with whom.
const APRONS = ['#d9cfb4', '#7f9468', '#c0784e', '#8fa6b4', '#8c6a9a'];
const SKINS = ['#f2cda9', '#e0ac7f', '#c68a5c', '#a06a42', '#7a4c30', '#f5d8bd'];
const HAIRS = ['#3a2a20', '#6b4526', '#a8703a', '#d9b26a', '#b9b4aa', '#8a3f22', '#1f1b1c'];
const HATS = ['#e6cd8c', '#dcbd76', '#eed9a4', '#cfae6c'];
const BOOTS = ['#4f6b45', '#5a4030', '#3f4f66', '#8a4a35', '#6b6a4a'];
const GLOVES = ['#c79a5a', '#a8b36a', '#c9705a', '#8aa0b0'];
/** What each kind of tool call looks like. */
const ACTS = { edit: 'dig', read: 'inspect', search: 'look', run: 'water', web: 'perch', delegate: 'wave', plan: 'plan', other: 'weed' };
const ACT_MIN = 1.7;

const THIGH = 0.21, SHIN = 0.233, ARM = 0.21, FORE = 0.225, HIP = 0.435;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion(), ONE = new Vector3(1, 1, 1);
const ma = new Matrix4(), mb = new Matrix4(), mc = new Matrix4(), root = new Matrix4(), body = new Matrix4(), head = new Matrix4();
const NONE = new Matrix4().makeScale(0, 0, 0);
const col = new Color();

// The pose, as flat numbers so that it can be eased all at once.
const P = ['hx', 'hy', 'hz', 'pitch', 'roll', 'twist', 'nod', 'yaw', 'tilt', 'lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'flx', 'fly', 'flz', 'frx', 'fry', 'frz', 'tx', 'ty', 'tz', 'spin', 'hat'];
/** Standing easy: hands by the sides, tool out of the way. */
const stand = () => ({ hx: 0, hy: 0, hz: 0, pitch: 0.03, roll: 0, twist: 0, nod: 0.05, yaw: 0, tilt: 0, lx: -0.25, ly: 0.36, lz: 0.05, rx: 0.25, ry: 0.36, rz: 0.05, flx: -0.09, fly: 0, flz: 0, frx: 0.09, fry: 0, frz: 0.02, tx: 0, ty: -1, tz: 0.15, spin: 0, hat: 0 });

/** Kneeling on one knee to work at the edge of a bed. */
const knelt = (o) => ({ hy: -0.19, hz: 0.02, pitch: 0.42, flz: 0.17, flx: -0.11, frz: -0.2, frx: 0.1, nod: 0.35, ...o });

// ------------------------------------------------------------------ what they do, one turn of it at a time
// A move lasts `[shortest, longest]` seconds and gives the pose at f (0 to 1) of it. `g` is the
// gardener, `n` a few numbers thrown for this turn, so that no two turns are quite the same.
const MOVES = {
  // Spade: raise, drive in with a foot, lever, toss aside.
  spade: { t: [1.7, 2.7], tool: 't_spade', two: true, pose: (f, g, n) => {
    const up = hump(f, 0, 0.16, 0.2, 0.32), press = hump(f, 0.24, 0.38, 0.5, 0.6), lift = hump(f, 0.52, 0.68, 0.74, 0.9);
    const side = lerp(0.35, 0.6, n[0]) * g.hand;
    const y = 0.58 + up * 0.16 - press * 0.12 + lift * 0.07;
    return { hy: -0.03 - press * 0.07 - 0.03 * lift, pitch: 0.24 + press * 0.24 - up * 0.1, twist: lift * side * 0.7, nod: 0.3, rx: 0.05 + lift * side * 0.35, ry: y, rz: 0.3 - press * 0.03 + lift * 0.03, tx: -lift * side * 0.75, ty: -1, tz: 0.12 + press * 0.3 + lift * 0.85, frz: 0.02 + press * 0.13, fry: hump(f, 0.2, 0.28, 0.5, 0.6) * 0.16, frx: 0.09 - press * 0.05, spin: lift * side };
  }, at: { 0.44: (g, w) => w.dig(g, 0.7), 0.76: (g, w) => w.toss(g) } },
  // Hoe: long pulls toward the feet, each a little to one side of the last.
  hoe: { t: [0.95, 1.6], tool: 't_hoe', two: true, pose: (f, g, n) => {
    const out = 0.5 + 0.5 * Math.cos(f * Math.PI * 2), lift = Math.max(0, Math.sin(f * Math.PI * 2 + Math.PI)) * 0.09;
    const s = (n[0] - 0.5) * 0.5;
    return { hy: -0.03, hz: -0.02 + out * 0.05, pitch: 0.2 + out * 0.16, twist: s * 0.6 + (out - 0.5) * 0.2, nod: 0.28, rx: 0.1 + s * 0.2, ry: 0.56 + lift, rz: 0.18 + out * 0.16, tx: s * 0.6, ty: -1, tz: 0.45 + out * 0.32, flz: 0.1, frz: -0.08 };
  }, at: { 0.7: (g, w) => w.dig(g, 0.35) } },
  // Trowel, on one knee: stab, scoop, pat.
  trowel: { t: [1.0, 1.8], tool: 't_trowel', pose: (f, g, n) => {
    const stab = hump(f, 0.02, 0.2, 0.3, 0.45), turnIt = hump(f, 0.32, 0.5, 0.6, 0.8), pat = f > 0.72 ? Math.abs(Math.sin((f - 0.72) * 22)) * 0.05 : 0;
    const s = (n[0] - 0.5) * 0.24;
    return knelt({ rx: 0.1 + s, ry: 0.5 - stab * 0.13 + turnIt * 0.05, rz: 0.36 + n[1] * 0.06, tx: turnIt * 0.6, ty: -1, tz: 0.5 + turnIt * 0.4, spin: turnIt * 1.2, lx: -0.13 + s, ly: 0.42 + pat, lz: 0.36, twist: s * 0.8, pitch: 0.44 + stab * 0.08 });
  }, at: { 0.24: (g, w) => w.dig(g, 0.5) } },
  // Reading a leaf through a glass.
  inspect: { t: [2.4, 4.4], tool: 't_lens', pose: (f, g, n) => {
    const x = Math.sin(f * 5 + n[0] * 6) * 0.07, z = Math.cos(f * 3.6 + n[1] * 6) * 0.04;
    const closer = hump(f, 0.3, 0.45, 0.7, 0.85);
    return { hy: -0.09 - closer * 0.05, hz: -0.03, pitch: 0.4 + closer * 0.14, nod: 0.2, tilt: Math.sin(f * 4 + n[2] * 5) * 0.2, rx: 0.07 + x, ry: 0.62 - closer * 0.04, rz: 0.37 + z, tx: 0.1, ty: -1, tz: 0.1, lx: -0.12 + x * 0.6, ly: 0.52, lz: 0.4 + z, flz: 0.09, frz: -0.09, twist: x };
  } },
  // Searching: a hand to the brow, up on the toes now and then.
  look: { t: [2.2, 4.2], pose: (f, g, n) => {
    const tip = hump(f, 0.35, 0.45, 0.6, 0.72) * n[1];
    const y = Math.sin(f * 4.4 + n[0] * 6.3) * 0.95;
    return { hy: 0.02 + tip * 0.05, pitch: -0.03, nod: -0.08, yaw: y, twist: y * 0.35, rx: 0.07 + y * 0.09, ry: 0.99, rz: 0.17, lx: -0.21, ly: 0.47, lz: -0.02, flz: 0.03 };
  } },
  // Watering: tip the can and wander along the row with it.
  water: { t: [2.6, 4.2], tool: 't_can', pose: (f, g, n) => {
    const pour = hump(f, 0.06, 0.2, 0.86, 0.96), s = Math.sin(f * Math.PI * (1.4 + n[0])) * 0.16 * (n[1] > 0.5 ? 1 : -1);
    return { hy: -0.015, pitch: 0.12 + pour * 0.06, twist: s * 1.3, nod: 0.3, rx: 0.13 + s, ry: 0.56 + pour * 0.05, rz: 0.31, tx: s * 0.2, ty: -1, tz: -pour * 0.62, lx: -0.2, ly: 0.42, lz: 0.03, flz: 0.06, frz: -0.05, roll: 0.05 };
  }, during: (g, w, dt, f) => f > 0.16 && f < 0.88 && w.pour(g, dt) },
  // Web: an arm out for the bird, and eyes on it.
  perch: { t: [2.8, 3.6], pose: (f, g, n) => ({ pitch: -0.02, nod: -0.05, yaw: 0.5 * g.hand, tilt: Math.sin(f * 6 + n[0] * 4) * 0.12, twist: 0.12 * g.hand, rx: 0.33, ry: 0.73 + Math.sin(f * 9) * 0.006, rz: 0.24, lx: -0.2, ly: 0.42, lz: 0.05 }) },
  // Delegating: come on in.
  wave: { t: [1.2, 1.9], pose: (f, g, n) => {
    const k = Math.sin(f * Math.PI * 2 * (2 + Math.round(n[0]))) * hump(f, 0, 0.15, 0.85, 1);
    return { hy: 0.015, pitch: -0.05, nod: -0.08, roll: -0.06, rx: 0.27 + k * 0.12, ry: 1.1 + Math.abs(k) * 0.02, rz: 0.06, lx: -0.2, ly: 0.44, lz: 0.04, tilt: k * 0.08 };
  } },
  // Planning: a seed packet, read front and back, and a scratch of the head.
  plan: { t: [3, 5], tool: 't_packet', pose: (f, g, n) => {
    const scratch = hump(f, 0.5, 0.58, 0.74, 0.82) * (n[0] > 0.4 ? 1 : 0);
    return { pitch: 0.08, nod: 0.34 - scratch * 0.3, tilt: scratch * 0.2, rx: 0.07, ry: 0.64, rz: 0.27, tx: 0, ty: -0.9, tz: 0.4, spin: hump(f, 0.28, 0.36, 0.95, 1) * Math.PI, lx: lerp(-0.07, -0.13, scratch), ly: lerp(0.63, 0.98 + Math.sin(f * 60) * 0.015, scratch), lz: lerp(0.27, 0.06, scratch) };
  } },
  // Anything else: weeding, and the weed goes over the shoulder.
  weed: { t: [1.5, 2.6], pose: (f, g, n) => {
    const pull = span(f, 0.3, 0.52), fling = hump(f, 0.56, 0.7, 0.76, 0.95), s = (n[0] - 0.5) * 0.3;
    return knelt({ pitch: 0.5 - pull * 0.26 + fling * 0.02, rx: 0.08 + s + fling * 0.17, ry: 0.4 + pull * 0.16 * (1 - span(f, 0.8, 1)) + fling * 0.5, rz: 0.4 - pull * 0.05 - fling * 0.42, lx: -0.1 + s, ly: 0.4, lz: 0.38, twist: s - fling * 0.4 });
  }, at: { 0.5: (g, w) => w.dig(g, 0.4), 0.72: (g, w) => w.weed(g) } },

  // ---------------- between calls: whatever takes their fancy
  pat: { t: [1.3, 2.4], pose: (f, g, n) => { const a = Math.abs(Math.sin(f * 11 + n[0])), b = Math.abs(Math.sin(f * 11 + 1.6 + n[0])); return knelt({ rx: 0.12, ry: 0.41 + a * 0.05, rz: 0.37, lx: -0.12, ly: 0.41 + b * 0.05, lz: 0.37, pitch: 0.46 }); }, at: { 0.4: (g, w) => w.brush(g, 0.4) } },
  smell: { t: [2.4, 3.8], pose: (f, g, n) => { const k = hump(f, 0.1, 0.3, 0.7, 0.9); return { hy: -0.11 * k, hz: -0.02, pitch: 0.12 + 0.42 * k, nod: 0.12 - 0.22 * hump(f, 0.4, 0.5, 0.6, 0.7), tilt: 0.12 * k, lx: -0.1, ly: 0.56, lz: 0.12 + 0.27 * k, rx: 0.17, ry: 0.44, rz: -0.02, flz: 0.09, frz: -0.08 }; }, at: { 0.3: (g, w) => w.brush(g, 0.25) } },
  brow: { t: [1.8, 2.8], pose: (f, g, n) => { const k = hump(f, 0.05, 0.22, 0.7, 0.92); return { pitch: 0.06 - 0.1 * k, nod: -0.1 * k, rx: lerp(0.25, 0.1 - 0.2 * span(f, 0.3, 0.62), k), ry: lerp(0.38, 0.965, k), rz: lerp(0.05, 0.19, k), lx: -0.23, ly: 0.45, lz: 0, hat: -0.16 * k }; } },
  stretch: { t: [2.2, 3.4], pose: (f, g, n) => { const k = hump(f, 0.08, 0.35, 0.62, 0.9); return { hy: 0.01 * k, hz: 0.045 * k, pitch: 0.04 - 0.3 * k, nod: -0.2 * k, lx: -0.17, ly: 0.45, lz: -0.13 * k, rx: 0.17, ry: 0.45, rz: -0.13 * k, flx: -0.12, frx: 0.12 }; } },
  gaze: { t: [2.6, 5], pose: (f, g, n) => ({ pitch: -0.03, nod: -0.28 * hump(f, 0.1, 0.3, 0.8, 1), yaw: (n[0] - 0.5) * 1.5 * hump(f, 0.05, 0.25, 0.85, 1), tilt: 0.07, lx: -0.2, ly: 0.43, lz: 0.02, rx: 0.2, ry: 0.43, rz: 0.02, roll: Math.sin(f * 5) * 0.03, hx: Math.sin(f * 5) * 0.012 }) },
  hum: { t: [2.4, 4], pose: (f, g, n) => { const k = Math.sin(f * Math.PI * 2 * (2 + Math.round(n[0] * 2))); return { hx: k * 0.02, hy: -0.012 * Math.abs(k), roll: -k * 0.07, tilt: k * 0.13, nod: 0.02, lx: -0.23, ly: 0.4, lz: 0.05 + k * 0.05, rx: 0.23, ry: 0.4, rz: 0.05 - k * 0.05, flz: 0.02, fly: Math.max(0, k) * 0.02 }; } },
  hatfix: { t: [1.5, 2.3], pose: (f, g, n) => { const k = hump(f, 0.06, 0.28, 0.72, 0.94); return { nod: 0.08 * k, lx: lerp(-0.25, -0.24, k), ly: lerp(0.38, 1.06, k), lz: 0.06, rx: lerp(0.25, 0.24, k), ry: lerp(0.38, 1.06, k), rz: 0.06, hat: Math.sin(f * 24) * 0.1 * k }; } },

  // ---------------- not working
  wait: { t: [2.2, 3.8], pose: (f, g, n) => { const k = hump(f, 0, 0.12, 0.88, 1); return { hy: 0.012 * k + 0.025 * Math.abs(Math.sin(f * 9)) * (n[0] > 0.6 ? 1 : 0), pitch: -0.05, nod: -0.13, roll: -0.05, rx: 0.17 + Math.sin(f * 7 + n[1] * 6) * 0.035, ry: 1.13, rz: 0.07, lx: -0.2, ly: 0.44, lz: 0.03 }; } },
  slump: { t: [2.6, 4.4], pose: (f, g, n) => { const k = hump(f, 0.4, 0.5, 0.6, 0.72) * (n[0] > 0.5 ? 1 : 0); return { hy: -0.05, hz: -0.02, pitch: 0.36, nod: 0.45, yaw: Math.sin(f * 6.3) * 0.22, lx: -0.19, ly: 0.27, lz: 0.16, rx: 0.19, ry: 0.27, rz: 0.16, frz: 0.02 + 0.15 * k, fry: 0.03 * k, hat: 0.1 }; } },
  // Resting on something: the seat says how.
  bench: { t: [3, 6], pose: (f, g, n) => { const a = Math.sin(f * 6.3 * (1 + n[0])), sip = hump(f, 0.35, 0.45, 0.55, 0.65) * (n[1] > 0.6 ? 1 : 0); return { pitch: -0.13, nod: 0.05 - 0.15 * sip, yaw: (n[2] - 0.5) * 1.1, lx: -0.17, ly: 0.2, lz: 0.22, rx: lerp(0.17, 0.05, sip), ry: lerp(0.2, 0.42, sip), rz: 0.22, flx: -0.08, flz: 0.22 + a * 0.06, fly: 0.1 + Math.max(0, a) * 0.05, frx: 0.08, frz: 0.22 - a * 0.06, fry: 0.1 + Math.max(0, -a) * 0.05 }; } },
  edge: { t: [3, 6], pose: (f, g, n) => ({ pitch: 0.24, nod: 0.05 - 0.2 * hump(f, 0.2, 0.4, 0.6, 0.8), yaw: (n[0] - 0.5) * 1.2, tilt: 0.1, lx: -0.1, ly: 0.2, lz: 0.26, rx: 0.1, ry: 0.2, rz: 0.26, flx: -0.12, flz: 0.26, fly: 0, frx: 0.12, frz: 0.24, fry: 0 }) },
  grass: { t: [3, 6], pose: (f, g, n) => ({ pitch: -0.38, nod: 0.28, yaw: Math.sin(f * 5 + n[0] * 6) * 0.4, lx: -0.26, ly: 0.05, lz: -0.2, rx: 0.26, ry: 0.05, rz: -0.2, flx: -0.07, flz: 0.4, fly: 0.02, frx: 0.09, frz: 0.32, fry: 0.02 + 0.03 * Math.max(0, Math.sin(f * 18)), hat: 0 }) },
  nap: { t: [4, 7], pose: (f, g, n) => ({ pitch: -1.33, nod: 0.1, tilt: 0.1, hy: 0.0, lx: -0.13, ly: 0.2, lz: 0.02, rx: 0.13, ry: 0.2, rz: 0.03, flx: -0.09, flz: 0.42, fly: 0.02, frx: 0.13, frz: 0.41, fry: 0.02, hat: 0.95 }) },
  // The harvest home.
  cheer: { t: [0.8, 1.5], pose: (f, g, n) => { const k = Math.sin(f * Math.PI); return { hy: k * 0.16 * (0.6 + n[0] * 0.6), fly: k * 0.13, fry: k * 0.11, pitch: -0.1 * k, nod: -0.2, lx: -0.24, ly: 0.7 + k * 0.45, lz: 0.06, rx: 0.24, ry: 0.7 + k * 0.45, rz: 0.06, roll: (n[1] - 0.5) * 0.2 }; } },
  clap: { t: [1.2, 2.2], pose: (f, g, n) => { const k = Math.abs(Math.sin(f * 14)); return { nod: -0.05, pitch: 0.02, hy: -0.01 * k, lx: -0.03 - k * 0.09, ly: 0.7, lz: 0.27, rx: 0.03 + k * 0.09, ry: 0.7, rz: 0.27, tilt: Math.sin(f * 7) * 0.08 }; } },
};
const DIGS = ['spade', 'hoe', 'trowel'];
const FANCIES = ['pat', 'smell', 'brow', 'stretch', 'gaze', 'hum', 'hatfix'];
/** What a call's act is made of, given who does it. */
const DOES = { dig: (g) => g.digs, inspect: () => 'inspect', look: () => 'look', water: () => 'water', perch: () => 'perch', wave: () => 'wave', plan: () => 'plan', weed: () => 'weed' };
const TOOLS = ['t_spade', 't_hoe', 't_trowel', 't_lens', 't_can', 't_packet'];

class Gardener {
  constructor(agent, lead, slot, others) {
    this.tag = agent.tag;
    this.slot = slot;
    const seed = [...agent.tag].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) + 11;
    const r = (this.r = dice(seed * 977));
    this.parent = agent.parent;
    // Who they are.
    this.size = (agent.parent ? 0.84 : 1.02) * r.range(0.93, 1.09);
    this.wide = r.range(0.9, 1.18);
    this.hand = 1;
    const free = SHIRTS.filter((c) => !others.some((o) => o.colors.tint_shirt === c));
    const aprons = APRONS.filter((c) => !others.some((o) => !o.parent && o.colors.tint_apron === c));
    this.colors = {
      tint_skin: r.pick(SKINS), tint_shirt: r.pick(free), tint_apron: lead ? lead.colors.tint_apron : r.pick(aprons.length ? aprons : APRONS), tint_trousers: r.pick(TROUSERS),
      tint_hair: r.pick(HAIRS), tint_hat: r.pick(HATS), tint_boot: r.pick(BOOTS), tint_glove: r.pick(GLOVES), tint_band: BANDS[agent.role] ?? BANDS.crew,
    };
    this.hair = r.pick(['g_hair_short', 'g_hair_bun', 'g_hair_braids', 'g_hair_curly']);
    this.beard = this.hair !== 'g_hair_braids' && this.hair !== 'g_hair_bun' && r.chance(0.45);
    this.glasses = r.chance(0.35);
    this.flower = r.chance(0.4);
    this.brim = r.range(0.88, 1.14);
    this.cock = r.range(-0.16, 0.16);
    // How they move.
    this.tempo = r.range(0.8, 1.28);
    this.pace = r.range(0.92, 1.28);
    this.stride = r.range(0.25, 0.33);
    this.bounce = r.range(0.012, 0.034);
    this.sway = r.range(0.03, 0.1);
    this.swing = r.range(0.1, 0.2);
    this.ease = r.range(6.5, 10.5);
    this.digs = r.pick(DIGS);
    this.likes = [...FANCIES].sort(() => r() - 0.5).slice(0, 4);
    this.lag = r.range(0.08, 0.75);      // how long they take to notice
    this.rest = r.range(2, 7);
    this.drift = r.range(-0.22, 0.22);
    this.mood = new Mood(r, 0.8);
    this.r.range(0, 1);

    this.x = LANE.x;
    this.z = LANE.z;
    this.a = -Math.PI / 2;
    this.v = 0;
    this.gait = r.range(0, 1);
    this.here = 0;                       // fades in and out in the lane behind the wall
    this.path = [];
    this.goal = null;
    this.seat = null;
    this.sat = 0;
    this.act = null;
    this.actUntil = 0;
    this.queue = [];
    this.move = null;
    this.f = 0;
    this.n = [0, 0, 0];
    this.turns = 0;
    this.time = 0;
    this.pose = stand();
    this.toolK = 0;
    this.tool = null;
    this.talk = 9;
    this.blink = r.range(0.5, 4);
    this.leaving = false;
    this.shy = r.range(9, 26);           // how long before they try another spot
  }

  get arrived() {
    return !this.path.length;
  }

  go(to) {
    if (this.goal === to) return;
    this.goal = to;
    this.path = route({ x: this.x, z: this.z }, to).map((p, i, all) => (i === all.length - 1 ? p : { x: p.x + Math.cos(this.a) * this.drift, z: p.z + this.drift }));
  }

  /** Something happened to the agent; the gardener takes a moment to notice. */
  hear(tool) {
    this.queue.push({ act: ACTS[tool] ?? 'weed', in: this.lag * this.r.range(0.6, 1.4), web: tool === 'web' });
    if (this.queue.length > 3) this.queue.shift();
  }

  start(name) {
    const r = this.r;
    const m = MOVES[name];
    this.move = m;
    this.moveName = name;
    this.f = 0;
    this.len = r.range(...m.t) / this.tempo;
    this.n = [r(), r(), r()];
    this.fired = new Set();
  }

  choose() {
    const r = this.r;
    const s = this.status;
    if (this.cheering) return r.chance(0.5) ? 'cheer' : 'clap';
    if (this.seat) return this.seat.how;
    if (s === 'waiting') return 'wait';
    if (s === 'error') return 'slump';
    if (this.act) {
      this.turns++;
      const does = DOES[this.act](this);
      // Nobody digs like a machine: every few strokes, a breather.
      if (this.act === 'dig' && this.turns > 2 && r.chance(0.3)) { this.turns = 0; return r.pick(['brow', 'stretch', 'hatfix']); }
      return does;
    }
    return r.pick(this.likes);
  }

  update(dt, w, others) {
    const r = this.r;
    const awake = this.mood.update(dt, w.stir);
    // A gardener told to stop finishes easing to a halt; nothing more happens until the garden stirs.
    const d = dt * awake;
    this.time += d;
    this.talk += d;
    if (awake < 0.02) return;
    for (const e of this.queue) e.in -= d;
    while (this.queue.length && this.queue[0].in <= 0) {
      const e = this.queue.shift();
      if (this.act !== e.act) { this.move = null; this.turns = 0; }
      this.act = e.act;
      this.actUntil = this.time + ACT_MIN * r.range(0.9, 1.5);
      if (e.web) w.messenger(this);
    }
    if (this.act && !this.busy && this.time > this.actUntil && (!this.move || this.f > 0.9)) this.act = null;

    this.walk(d, others);
    if (this.arrived && this.v < 0.12) {
      const seat = this.seat;
      this.sat = toward(this.sat, seat ? 1 : 0, 3.2, d);
      const want = seat ? seat.a : this.status === 'waiting' && !this.act ? 0 : this.goal?.a ?? this.a;
      this.a += turn(this.a, want) * (1 - Math.exp(-4.2 * this.tempo * d));
      if (!this.move || this.f >= 1) this.start(this.choose());
    } else {
      this.move = null;
      this.sat = toward(this.sat, 0, 5, d);
    }

    const to = stand();
    if (this.move) {
      const was = this.f;
      this.f = Math.min(1, this.f + d / this.len);
      Object.assign(to, this.move.pose(this.f, this, this.n));
      for (const k in this.move.at ?? {}) if (was < k && this.f >= k) this.move.at[k](this, w);
      this.move.during?.(this, w, d, this.f);
    } else this.stroll(to);
    // Breathing, each at their own rate; and a nod or two when their agent talks.
    const br = Math.sin(this.time * 1.7 * this.tempo + this.slot * 2.1);
    to.pitch += br * 0.012;
    to.ly += br * 0.005;
    to.ry += br * 0.005;
    if (this.talk > 0 && this.talk < 1.5) { to.nod += Math.sin(this.talk * 9 * this.tempo) * 0.16 * (1 - this.talk / 1.5); to.tilt += Math.sin(this.talk * 5) * 0.07; if (!this.move?.tool) to.lz += 0.1 * hump(this.talk, 0, 0.3, 0.9, 1.4), to.ly += 0.14 * hump(this.talk, 0, 0.3, 0.9, 1.4); }
    if (w.raining(this) > 0.4 && !this.move?.tool && !this.seat) { to.nod += 0.12; to.hy -= 0.02; to.ly = lerp(to.ly, 1.05, 0.9); to.lx = lerp(to.lx, -0.22, 0.9); to.lz = lerp(to.lz, 0.1, 0.9); }

    // The body follows at its own pace; walking feet have to keep up with the ground.
    const k = 1 - Math.exp(-this.ease * d), quick = this.move ? k : 1 - Math.exp(-22 * d);
    for (const n of P) this.pose[n] += (to[n] - this.pose[n]) * (n[0] === 'f' && n.length === 3 ? quick : k);

    const tool = this.move?.tool ?? (this.act && !this.move ? MOVES[DOES[this.act](this)]?.tool : null) ?? null;
    if (tool !== this.tool) { this.toolK -= d * 6; if (this.toolK <= 0) { this.toolK = 0; this.tool = tool; } }
    else this.toolK = Math.min(1, this.toolK + d * 5);

    this.blink -= d;
    if (this.blink < -0.13) this.blink = r.chance(0.2) ? 0.12 : r.range(1.4, 6.5);
  }

  walk(d, others) {
    if (this.path.length) {
      const last = this.path.length === 1;
      const p = this.path[0];
      const dx = p.x - this.x, dz = p.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < (last ? 0.05 : 0.42)) {
        this.path.shift();
        if (!this.path.length) { this.x = p.x; this.z = p.z; }
        return;
      }
      const far = dist + this.path.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - this.path[i].x, q.z - this.path[i].z), 0);
      // A stroll, but with the whole garden to cross they step out; and they slow for corners.
      let want = this.pace * lerp(1, 1.9, span(far, 3, 9)) * (last ? clamp(dist * 2.4, 0.25, 1) : 1);
      let ax = dx / dist, az = dz / dist;
      for (const o of others) {
        if (o === this) continue;
        const ox = this.x - o.x, oz = this.z - o.z;
        const l = Math.hypot(ox, oz);
        if (l > 0.02 && l < 0.75) { const k = (0.75 - l) * 1.7; ax += (ox / l) * k - (oz / l) * k * 0.7; az += (oz / l) * k + (ox / l) * k * 0.7; }
      }
      const head = Math.atan2(ax, az);
      const off = turn(this.a, head);
      this.a += off * (1 - Math.exp(-7 * d));
      want *= clamp(1.25 - Math.abs(off) * 0.9, 0.15, 1);
      this.v = toward(this.v, want, 5, d);
      const nx = this.x + (Math.sin(this.a) * 0.75 + ax * 0.25) * this.v * d, nz = this.z + (Math.cos(this.a) * 0.75 + az * 0.25) * this.v * d;
      this.x = nx;
      this.z = nz;
      this.gait += (this.v * d) / (this.stride * 4 * this.size);
    } else this.v = toward(this.v, 0, 9, d);
  }

  /** The walk: feet stay where they land; hips, hands and head go with them. */
  stroll(to) {
    const k = clamp(this.v / 0.5);
    const foot = (ph) => {
      ph -= Math.floor(ph);
      const L = this.stride;
      // On the ground for 58% of the cycle, sliding back at exactly walking pace under the body.
      if (ph < 0.58) return [L * (1 - (2 * ph) / 0.58), 0];
      const t = (ph - 0.58) / 0.42;
      return [L * (-1 + 2 * smooth(t)), Math.sin(Math.PI * t) * 0.09];
    };
    const [lz, ly] = foot(this.gait * 1.16), [rz, ry] = foot(this.gait * 1.16 + 0.5);
    const c = Math.sin(this.gait * 1.16 * Math.PI * 2 + 0.9);
    Object.assign(to, { flz: lz * k * 0.62, fly: ly * k, frz: rz * k * 0.62, fry: ry * k, hy: -0.028 * k + Math.abs(c) * this.bounce * k, hx: c * 0.012, roll: c * this.sway * k, twist: -c * 0.13 * k, pitch: 0.06 + 0.07 * k * clamp(this.v / 1.6), nod: 0.02, tilt: -c * this.sway * 0.6 });
    to.lz = 0.03 - c * this.swing * k;
    to.rz = 0.03 + c * this.swing * k;
    to.ly = to.ry = 0.385;
    const carried = this.tool;
    if (carried === 't_spade' || carried === 't_hoe') Object.assign(to, { rx: 0.17, ry: 0.56, rz: 0.17, tx: 0.12, ty: 0.86, tz: -0.62 });   // on the shoulder
    else if (carried) Object.assign(to, { ry: 0.44, rx: 0.25, tx: 0, ty: -1, tz: 0.1 });
  }

  /** Writes this gardener's limbs into the crowd. */
  draw(crowd) {
    const o = this.pose, i = this.slot;
    const k = this.size * smooth(this.here);
    if (k < 0.01) return crowd.hide(i);
    const seat = this.seat ? this.seat.y / Math.max(k, 0.2) + 0.075 : HIP;
    const hipY = lerp(HIP, seat, this.sat) + o.hy;
    root.compose(v1.set(this.x, 0, this.z), q1.setFromAxisAngle(Y, this.a), v2.setScalar(k));
    this.root = (this.root ?? new Matrix4()).copy(root);

    q1.setFromAxisAngle(Y, o.twist).multiply(q2.setFromAxisAngle(X, o.pitch)).multiply(q2.setFromAxisAngle(Z, o.roll));
    body.compose(v1.set(o.hx, hipY, o.hz), q1, v2.set(this.wide, 1, lerp(1, this.wide, 0.8)));
    crowd.put('g_torso', i, ma.multiplyMatrices(root, body));
    // The head looks where it likes and makes up for some of the stoop.
    const stoop = this.moveName === 'nap' ? 0 : 0.55;
    v3.set(0, 0.365, 0).applyMatrix4(body);
    q1.setFromAxisAngle(Y, o.twist * 0.5 + o.yaw).multiply(q2.setFromAxisAngle(X, o.pitch * (1 - stoop) + o.nod)).multiply(q2.setFromAxisAngle(Z, o.roll * 0.4 + o.tilt));
    head.compose(v3, q1, ONE).premultiply(root);
    crowd.put('g_head', i, head);
    crowd.put('g_eyes', i, mb.compose(v1.set(0, 0.165, 0), q1.identity(), v2.set(1, this.blink < 0 || this.moveName === 'nap' ? 0.12 : 1, 1)).premultiply(head));
    crowd.put(this.hair, i, head);
    if (this.beard) crowd.put('g_beard', i, head);
    if (this.glasses) crowd.put('g_glasses', i, head);
    const over = Math.max(0, o.hat);
    mb.compose(v1.set(0, 0.228 - over * 0.02, 0.0 + over * 0.12), q1.setFromAxisAngle(X, -0.1 + o.hat).multiply(q2.setFromAxisAngle(Z, this.cock)), v2.set(this.brim, 1, this.brim)).premultiply(head);
    crowd.put('g_hat', i, mb);
    if (this.flower) crowd.put('g_hatflower', i, mc.compose(v1.set(0.13, 0.04, 0.125), q1.setFromAxisAngle(Y, 0.8).multiply(q2.setFromAxisAngle(X, 1.4)), v2.setScalar(1)).premultiply(mb));

    // Tool and hands. A long tool is held in two places, so the off hand follows it.
    const hr = v4.set(o.rx * lerp(1, this.wide, 0.5), o.ry + (this.sat > 0.5 ? hipY - 0.12 : 0) * this.sat, o.rz);
    const hl = v5.set(o.lx * lerp(1, this.wide, 0.5), o.ly + (this.sat > 0.5 ? hipY - 0.12 : 0) * this.sat, o.lz);
    if (this.moveName === 'nap' && this.sat > 0.3) { hr.set(0.1, 0.23, 0).applyMatrix4(body).add(v1.set(0, 0.13, 0)); hl.set(-0.1, 0.2, 0).applyMatrix4(body).add(v1.set(0, 0.13, 0)); }
    if (this.moveName === 'grass' && this.sat > 0.3) { hr.y = hl.y = 0.03; }
    const dir = v1.set(o.tx, o.ty, o.tz).normalize();
    if (this.tool && this.toolK > 0.02) {
      q1.setFromUnitVectors(v2.set(0, -1, 0), dir).multiply(q2.setFromAxisAngle(Y, o.spin));
      const long = this.tool === 't_spade' || this.tool === 't_hoe';
      mb.compose(hr, q1, v2.setScalar(this.toolK));
      crowd.put(this.tool, i, mc.multiplyMatrices(root, mb));
      this.tip = (this.tip ?? new Vector3()).set(0, this.tool === 't_can' ? -0.03 : -0.66, this.tool === 't_can' ? 0.3 : 0).applyMatrix4(mc);
      if (long && this.toolK > 0.5 && this.move) hl.set(-0.02, this.tool === 't_spade' ? 0.24 : 0.28, 0).applyMatrix4(mb);
    }
    this.handAt = (this.handAt ?? new Vector3()).copy(hr).applyMatrix4(root);
    for (const [sx, h, up, fo] of [[-1, hl, 'g_uparm_l', 'g_forearm_l'], [1, hr, 'g_uparm_r', 'g_forearm_r']]) {
      v3.set(sx * 0.158, 0.285, 0).applyMatrix4(body);
      // Elbows out and back.
      this.limb(crowd, i, up, fo, v3, h, v1.set(sx * 0.55, -0.35, -0.75), ARM, FORE);
    }
    for (const [sx, up, sh, fx, fy, fz] of [[-1, 'g_thigh_l', 'g_shin_l', o.flx, o.fly, o.flz], [1, 'g_thigh_r', 'g_shin_r', o.frx, o.fry, o.frz]]) {
      v3.set(sx * 0.082 * this.wide, -0.03, 0).applyMatrix4(body);
      const seatDrop = this.sat * (this.seat?.how === 'bench' ? 0.06 : 0);
      v2.set(fx * this.wide, Math.max(0.0, fy) + seatDrop, fz);
      this.limb(crowd, i, up, sh, v3, v2, v1.set(sx * 0.12, 0.1, 1), THIGH, SHIN, true);
    }
  }

  limb(crowd, i, upper, lower, from, to, pole, l1, l2, leg) {
    const dir = new Vector3().subVectors(to, from);
    const reach = l1 + l2 - 0.002;
    const d = clamp(dir.length(), 0.06, reach);
    dir.normalize();
    const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const side = pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = new Vector3().copy(from).addScaledVector(dir, Math.cos(a) * l1).addScaledVector(side, Math.sin(a) * l1);
    const end = new Vector3().copy(from).addScaledVector(dir, d);
    // -Y runs down each link; its front (+Z) faces forward for a leg, away from the bend for an arm.
    const link = (p0, p1, key) => {
      const y = new Vector3().subVectors(p0, p1).normalize();
      const z = new Vector3().copy(leg ? Z : side).multiplyScalar(leg ? 1 : -1);
      if (Math.abs(z.dot(y)) > 0.97) z.set(0, 1, 0);
      z.addScaledVector(y, -z.dot(y)).normalize();
      const x = new Vector3().crossVectors(y, z);
      ma.makeBasis(x, y, z).setPosition(p0).premultiply(root);
      crowd.put(key, i, ma);
    };
    link(from, elbow, upper);
    link(elbow, end, lower);
  }
}

/** Every part of every gardener, one instanced mesh per part and colour. */
class Crowd {
  constructor(nodes, mats) {
    this.group = new Group();
    this.parts = {};
    const twice = ['g_uparm', 'g_forearm', 'g_thigh', 'g_shin'];
    for (const name of Object.keys(nodes).filter((n) => /^(g|t)_/.test(n) && n !== 't_basket')) {
      nodes[name].updateWorldMatrix(true, true);
      const inv = nodes[name].matrixWorld.clone().invert();
      const keys = twice.includes(name) ? [`${name}_l`, `${name}_r`] : [name];
      const meshes = [];
      nodes[name].traverse((o) => {
        if (!o.isMesh) return;
        const im = new InstancedMesh(o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), mats[o.material.name] ?? o.material, MAX * keys.length);
        im.instanceMatrix.setUsage(DynamicDrawUsage);
        im.tint = o.material.name.startsWith('tint_') ? o.material.name : null;
        im.castShadow = o.material.name !== 'glass';
        im.receiveShadow = true;
        im.frustumCulled = false;
        for (let i = 0; i < im.count; i++) { im.setMatrixAt(i, NONE); if (im.tint) im.setColorAt(i, col.set('#ffffff')); }
        meshes.push(im);
        this.group.add(im);
      });
      keys.forEach((k, n) => (this.parts[k] = { meshes, off: n * MAX }));
    }
    this.on = Array.from({ length: MAX }, () => new Set());
    this.was = Array.from({ length: MAX }, () => new Set());
  }
  put(name, i, m) {
    const p = this.parts[name];
    this.on[i].add(name);
    for (const im of p.meshes) im.setMatrixAt(i + p.off, m);
  }
  hide(i) {
    for (const n of this.was[i]) for (const im of this.parts[n].meshes) im.setMatrixAt(i + this.parts[n].off, NONE);
    this.was[i].clear();
  }
  dress(i, colors) {
    for (const p of Object.values(this.parts)) for (const im of p.meshes) if (im.tint && colors[im.tint]) { im.setColorAt(i + p.off, col.set(colors[im.tint])); im.instanceColor.needsUpdate = true; }
  }
  begin() {
    for (const s of this.on) s.clear();
  }
  end() {
    for (let i = 0; i < MAX; i++) {
      for (const n of this.was[i]) if (!this.on[i].has(n)) for (const im of this.parts[n].meshes) im.setMatrixAt(i + this.parts[n].off, NONE);
      this.was[i] = new Set(this.on[i]);
    }
    for (const p of Object.values(this.parts)) for (const im of p.meshes) im.instanceMatrix.needsUpdate = true;
  }
}

export class Gardeners {
  constructor(nodes, mats) {
    this.crowd = new Crowd(nodes, mats);
    this.group = this.crowd.group;
    this.list = [];
    this.asked = 0;
    // The gate's two leaves, each on its own hinge and its own spring.
    this.leaves = ['gate_l', 'gate_r'].map((n, i) => {
      const o = nodes[n];
      o.position.set(GATE.x + (i ? 0.9 : -0.9), 0, GATE.z);
      o.traverse((c) => c.isMesh && (c.castShadow = c.receiveShadow = true));
      this.group.add(o);
      return { o, a: 0, v: 0, s: i ? 1 : -1, k: i ? 15 : 21, d: i ? 2.4 : 3.1 };
    });
  }

  find(tag) {
    return this.list.find((g) => g.tag === tag);
  }

  ensure(a) {
    let g = this.find(a.tag);
    if (!g) {
      const slot = Array.from({ length: MAX }, (_, i) => i).find((i) => !this.list.some((o) => o.slot === i));
      if (slot === undefined) return null;
      g = new Gardener(a, a.parent ? this.find(a.parent) : null, slot, this.list);
      this.list.push(g);
      this.crowd.dress(slot, g.colors);
      // At the very start they are already at work; later ones come in at the gate.
      g.fresh = !this.settled;
    }
    g.leaving = false;
    g.parent = a.parent;
    if (g.role !== a.role) { g.role = a.role; g.colors.tint_band = BANDS[a.role] ?? BANDS.crew; this.crowd.dress(g.slot, g.colors); }
    g.status = a.status === 'tool' ? 'working' : a.status;
    return g;
  }

  hear(e) {
    const g = e.type === 'join' && e.agent ? this.ensure(e.agent) : this.find(e.tag);
    if (!g) return;
    if (e.type === 'tool') g.hear(e.tool);
    else if (e.type === 'talk') g.talk = -g.lag;
    else if (e.type === 'status' && e.agent) g.status = e.agent.status === 'tool' ? 'working' : e.agent.status;
  }

  /** The crew as the display tells it. */
  meet(crew) {
    const here = new Set();
    for (const a of crew) {
      here.add(a.tag);
      const g = this.ensure(a);
      if (!g) continue;
      g.busy = !!a.tool;
      // A call in flight that no beat announced (the world opened in the middle of it) still shows.
      if (a.tool && !g.act && !g.queue.length) g.hear(a.tool);
    }
    for (const g of this.list) if (!here.has(g.tag)) g.leaving = true;
    this.settled = true;
  }

  /** Who goes where: a lead to the growing bed, its crew round it, the finished to a seat, the gone to the gate. */
  place(bed, now) {
    const taken = new Set();
    const seats = new Set(this.list.map((g) => g.seat).filter(Boolean));
    let leads = 0;
    const at = {};
    for (const g of this.list) {
      if (g.leaving) { g.seat = null; g.go(LANE); continue; }
      const resting = (g.status === 'done' || g.status === 'idle') && !g.act && !g.queue.length && !g.cheering;
      if (resting) {
        if (!g.seat) {
          g.seat = SEATS.filter((s) => !seats.has(s)).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z) + (g.r() - 0.5) * 3)[0] ?? null;
          if (g.seat) seats.add(g.seat);
        }
        if (g.seat) { g.go(g.seat); continue; }
      } else if (g.seat && !g.cheering) g.seat = null;
      const lead = g.parent ? this.find(g.parent) : null;
      const bored = now > (g.boredAt ?? 0) && !g.act && g.arrived;
      const home = !lead || lead.leaving ? Math.max(0, bed - leads++) : lead.home ?? bed;
      // The work is at the growing bed, but four are enough there: the rest, or anyone who feels like
      // it, sees to a bed that is already up.
      if (g.home !== home || bored) {
        g.home = home;
        g.away = home > 0 && (lead ? g.r.chance(0.3) : bored && g.r.chance(0.12)) ? 1 + g.r.int(Math.min(home, 3)) : 0;
      }
      if (!g.away && lead && home > 0 && (at[home] ?? 0) >= 4) g.away = 1 + (g.slot % Math.min(home, 2));
      g.bed = home - g.away;
      at[g.bed] = (at[g.bed] ?? 0) + 1;
      const spots = SPOTS[g.bed];
      // Everyone keeps a spot until they feel like another.
      if (g.spot && g.spotBed === g.bed && !bored && !taken.has(g.spot)) taken.add(g.spot);
      else {
        const free = spots.filter((s) => !taken.has(s) && !this.list.some((o) => o !== g && !o.leaving && o.spot === s && o.spotBed === g.bed));
        const s = free[Math.min(free.length - 1, g.r.int(bored ? 5 : 3))] ?? spots[g.slot % spots.length];
        g.spot = s;
        g.spotBed = g.bed;
        g.boredAt = now + g.shy * g.r.range(0.7, 1.5);
        taken.add(s);
      }
      g.go(g.spot);
    }
  }

  /** `w`: { stir, messenger, dig, toss, pour, weed, brush, raining, bed, cheering } */
  update(dt, w) {
    this.now = (this.now ?? 0) + (w.stir ? dt : 0);
    for (const g of this.list) g.cheering = w.cheering && !g.leaving && w.cheering > g.lag * 4 && w.cheering < 16 + g.rest * 2;
    this.place(w.bed, this.now);
    let near = 0;
    this.crowd.begin();
    for (const g of this.list) {
      if (g.fresh) { g.fresh = false; g.path = []; g.x = g.goal.x; g.z = g.goal.z; g.a = g.goal.a ?? 0; g.here = 1; g.sat = g.seat ? 1 : 0; }
      g.update(dt, w, this.list);
      const inLane = g.z < GATE.z - 0.55 && g.x > LANE.x - 0.7;
      g.here = clamp(g.here + dt * (g.leaving && inLane ? -2 : 1.6));
      if (g.goal !== g.seat && Math.abs(g.z - GATE.z) < 1.25 && Math.abs(g.x - GATE.x) < 1.2) near = Math.max(near, 1);
      g.draw(this.crowd);
    }
    for (const g of this.list) if (g.leaving && g.here <= 0) { this.crowd.hide(g.slot); this.crowd.on[g.slot].clear(); }
    this.list = this.list.filter((g) => !(g.leaving && g.here <= 0));
    this.crowd.end();
    const open = Math.max(near, w.gate ?? 0);
    for (const l of this.leaves) {
      const n = 2, h = dt / n;
      for (let i = 0; i < n; i++) { l.v += (l.k * ((open > 0 ? 1.45 : 0) - l.a) - l.d * l.v) * h; l.a = Math.max(-0.03, l.a + l.v * h); }
      l.o.rotation.y = l.a * l.s;
    }
  }
}
