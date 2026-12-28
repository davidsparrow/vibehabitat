// How green things are drawn: leaves that unfurl from where they are attached, bend with their stem,
// shiver by themselves and let the sun through. One set of shader patches for beds, tree and lawn.
import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, LinearFilter, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, RepeatWrapping, Vector3, Vector4 } from 'three';
import { field } from './life.js';

const noise = new DataTexture(field.data, field.size, field.size);
noise.wrapS = noise.wrapT = RepeatWrapping;
noise.magFilter = noise.minFilter = LinearFilter;
noise.needsUpdate = true;

/** Shared by every foliage shader. `walkers`: who is treading on the grass, and how heavily (w). */
export const uniforms = {
  uTime: { value: 0 },
  uGust: { value: noise },
  uWindT: { value: 0 },
  uWind: { value: new Vector3() }, // power now, a moment ago, a while ago: tufts settle one after another
  uWalkers: { value: Array.from({ length: 8 }, () => new Vector4(0, 0, -99, 0)) },
  uBoughs: { value: Array.from({ length: 20 }, () => new Vector4()) },
  uLeafing: { value: 0 },
  uBlossom: { value: 0 },
  uTurning: { value: new Color(0, 0, 0) },
};

const HASH = 'float hash1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }\n';

const PLANT = {
  pars: `attribute vec3 attach; attribute vec2 age; attribute vec4 aLife; attribute vec2 aWet; attribute float aSeed;
uniform float uTime;
${HASH}
vec3 grow(vec3 q, out float open){
  float g = aLife.x;
  float o = smoothstep(age.x, age.x + age.y, g);
  open = o * (1.0 + 0.18 * sin(o * 3.14159));
  vec3 p = attach + (q - attach) * open;
  float s = smoothstep(0.0, 0.9, g);
  p *= vec3(mix(0.22, 1.0, s), mix(0.06, 1.0, s), mix(0.22, 1.0, s));
  float far = length(q - attach);
  float id = dot(attach, vec3(13.1, 7.7, 17.3)) + aSeed * 57.0;
  float h1 = hash1(floor(id * 9.0));
  // Each leaf has its own quick shiver, and flinches on its own when a drop lands on it.
  float fl = sin(uTime * (4.0 + 5.0 * h1) + id) * aLife.w * far * 0.16;
  float k = fract(uTime * (0.7 + 0.8 * h1) + h1 * 13.0);
  fl -= aWet.x * exp(-6.0 * k) * cos(k * 26.0) * far * 0.34 * step(0.35, hash1(floor(uTime * (0.7 + 0.8 * h1) + h1 * 13.0) + h1 * 50.0));
  p.y += fl; p.x += fl * 0.5;
  float h = max(0.0, p.y);
  float lean = h * h / (0.55 + h);
  p.xz += aLife.yz * lean;
  p.y -= dot(aLife.yz, aLife.yz) * lean * 0.45 + aWet.y * lean * 0.3 * (0.4 + far);
  return p;
}`,
  normal: 'vec3 objectNormal = vec3(normal);',
  begin: 'float vOpen; vec3 transformed = grow(position, vOpen);',
};

const TREE = {
  pars: `attribute vec4 aLeaf;
uniform float uTime; uniform vec4 uBoughs[20]; uniform float uLeafing; uniform float uBlossom;
${HASH}
vec3 hang(vec3 q){
#ifdef BLOSSOM
  float o = smoothstep(aLeaf.z, aLeaf.z + 0.1, uBlossom) * (1.0 - smoothstep(aLeaf.z + 1.0, aLeaf.z + 1.1, uBlossom));
#else
  float o = smoothstep(aLeaf.z, aLeaf.z + 0.16, uLeafing);
#endif
  o *= 1.0 + 0.15 * sin(o * 3.14159);
  vec4 b = uBoughs[int(aLeaf.x + 0.5)];
  float id = aLeaf.y * 80.0 + dot(floor(q * 7.0), vec3(1.7, 3.1, 2.3));
  float fl = sin(uTime * (3.2 + 4.0 * hash1(floor(id))) + id) * b.w * 0.11;
  vec3 p = q * o;
  p.y += fl * length(q);
  mat3 m = mat3(instanceMatrix);
  float s2 = dot(m[0], m[0]);
  float own = 0.7 + 0.6 * aLeaf.y;
  return p + (vec3(b.x, b.y, b.z) * own * m) / max(s2, 1e-5) * step(0.001, o);
}`,
  normal: 'vec3 objectNormal = vec3(normal);',
  begin: 'vec3 transformed = hang(position);',
};

const GRASS = {
  pars: `attribute vec2 aBlade;
uniform float uTime; uniform float uWindT; uniform vec3 uWind; uniform sampler2D uGust; uniform vec4 uWalkers[8];
vec3 blow(vec3 q){
  vec3 at = instanceMatrix[3].xyz;
  float power = aBlade.x < 0.5 ? mix(uWind.x, uWind.y, aBlade.x * 2.0) : mix(uWind.y, uWind.z, aBlade.x * 2.0 - 1.0);
  float g = texture2D(uGust, at.xz * 0.055 - uWindT * vec2(0.062, 0.021)).r;
  float w = texture2D(uGust, at.xz * 0.031 + vec2(0.4, 0.0) - uWindT * vec2(0.017, 0.012)).g - 0.5;
  float k = g * g * 1.25 * power;
  float sh = sin(uTime * (3.0 + 4.0 * aBlade.x) + aBlade.x * 60.0) * 0.16 * k;
  vec2 push = vec2(k + sh, k * w * 1.7 + sh * 0.6) * (0.55 + 0.7 * aBlade.y);
  for (int i = 0; i < 8; i++) {
    vec2 d = at.xz - uWalkers[i].xz;
    float l = length(d);
    push += d / max(l, 0.03) * uWalkers[i].w * smoothstep(0.42, 0.08, l) * 1.6;
  }
  float h = q.y * length(instanceMatrix[1].xyz);
  vec3 off = vec3(push.x, 0.0, push.y) * h * h * 7.0;
  off.y = -dot(push, push) * h * 0.45;
  mat3 m = mat3(instanceMatrix);
  return q + (off * m) / dot(m[0], m[0]);
}`,
  normal: 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);',
  begin: 'vec3 transformed = blow(position);',
};

function patch(m, kind, defines, light, fluffy) {
  if (defines) m.defines = { ...m.defines, ...defines };
  m.onBeforeCompile = (s) => {
    for (const k in uniforms) s.uniforms[k] = uniforms[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${kind.pars}`).replace('#include <begin_vertex>', kind.begin);
    if (!light) return;
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', kind.normal);
    // Leaves and grass massed together are lit as one soft shape, whichever way each blade faces.
    if (fluffy) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    // At night some petals and caps keep a light of their own.
    if (defines?.GLOWS) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * smoothstep(0.12, 0.7, vColor.b) * 0.42;');
    // Sun coming through a leaf from behind, warm and only where the sun reaches.
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_physical_pars_fragment>',
      `#include <lights_physical_pars_fragment>
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float through = max(0.0, dot(-geometryNormal, directLight.direction)) * 0.55 + 0.1;
  reflectedLight.directDiffuse += through * directLight.color * material.diffuseColor * vec3(1.05, 1.15, 0.45) * RECIPROCAL_PI * float(${light.toFixed(2)});
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`,
    );
  };
  m.customProgramCacheKey = () => `${kind.begin}|${JSON.stringify(defines ?? {})}|${light}|${fluffy}`;
  return m;
}

const surface = (o) => new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.62, ...o });
const depth = () => new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });

export function foliageMaterials() {
  return {
    plant: patch(surface(), PLANT, null, 1.0),
    plantDepth: patch(depth(), PLANT),
    glow: patch(surface(), PLANT, { GLOWS: 1 }, 1.0),
    leaf: patch(surface({ roughness: 0.55 }), TREE, null, 1.0, true),
    leafDepth: patch(depth(), TREE),
    blossom: patch(surface({ roughness: 0.7 }), TREE, { BLOSSOM: 1 }, 1.4, true),
    blossomDepth: patch(depth(), TREE, { BLOSSOM: 1 }),
    grass: patch(surface({ roughness: 0.9 }), GRASS, null, 0.5, true),
  };
}

const c0 = new Color();
const rgb = (c) => (Array.isArray(c) ? c : c0.set(c).toArray());

/** Builds one plant's mesh out of stems, leaves, petals and balls, each knowing where it hangs and when it opens. */
export class Growth {
  constructor() {
    this.pos = [];
    this.col = [];
    this.att = [];
    this.age = [];
    this.idx = [];
    this.spots = [];
  }
  vert(p, c, at, age) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(...c);
    this.att.push(at.x, at.y, at.z);
    this.age.push(...age);
    return this.pos.length / 3 - 1;
  }
  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  /** A leaf or petal from `at`, pointing round to `yaw` and up by `pitch` (radians). */
  leaf(at, yaw, pitch, { len, wid, droop = 0.6, cup = 0.25, segs = 4, color, tip, rib, age = [0.1, 0.4], shape = (t) => Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08) ** 0.75), roll = 0, wave = 0 }) {
    const a = rgb(color), b = rgb(tip ?? color), mid = rgb(rib ?? color);
    const side = new Vector3(-Math.sin(yaw), 0, Math.cos(yaw));
    const p = at.clone();
    let rows = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const el = pitch - droop * t;
      const dir = new Vector3(Math.cos(yaw) * Math.cos(el), Math.sin(el), Math.sin(yaw) * Math.cos(el));
      const up = new Vector3().crossVectors(side, dir);
      if (i) p.addScaledVector(dir, len / segs);
      const w = Math.max(0.002, shape(t) * wid * 0.5);
      const s = side.clone().applyAxisAngle(dir, roll);
      const dark = 0.62 + 0.38 * Math.min(1, t * 1.6);
      const c = [0, 1, 2].map((k) => (a[k] + (b[k] - a[k]) * t) * dark);
      const lift = cup * w + (wave ? Math.sin(i * 2.6) * wave * w : 0);
      const l = p.clone().addScaledVector(s, w).addScaledVector(up, lift);
      const r = p.clone().addScaledVector(s, -w).addScaledVector(up, lift);
      if (i === segs) rows.push([this.vert(p, c, at, age)]);
      else rows.push([this.vert(l, c, at, age), this.vert(p, c.map((x, k) => x * 0.55 + mid[k] * 0.45 * (rib ? 1.25 : 1)), at, age), this.vert(r, c, at, age)]);
    }
    for (let i = 0; i < segs; i++) {
      const [l0, m0, r0] = rows[i];
      if (i === segs - 1) {
        const q = rows[i + 1][0];
        this.tri(l0, m0, q);
        this.tri(m0, r0, q);
      } else {
        const [l1, m1, r1] = rows[i + 1];
        this.idx.push(l0, m0, m1, l0, m1, l1, m0, r0, r1, m0, r1, m1);
      }
    }
    return p;
  }

  /** A stem through points. It grows with the plant, so it needs no age of its own. */
  stem(points, r0, r1, color, { age = [-1, 0.5], seg = 5, at } = {}) {
    const c = rgb(color);
    const rings = points.map((p, i) => {
      const d = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(0, i - 1)]).normalize();
      const u = Math.abs(d.y) > 0.9 ? new Vector3(1, 0, 0).cross(d).normalize() : new Vector3(0, 1, 0).cross(d).normalize();
      const v = d.clone().cross(u);
      const t = i / (points.length - 1);
      const r = r0 + (r1 - r0) * t;
      return Array.from({ length: seg }, (_, k) => {
        const a = (k / seg) * Math.PI * 2;
        const q = p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
        return this.vert(q, c.map((x) => x * (0.7 + 0.4 * t)), at ?? p, age);
      });
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) {
      const n = (k + 1) % seg;
      this.idx.push(rings[i][k], rings[i][n], rings[i + 1][n], rings[i][k], rings[i + 1][n], rings[i + 1][k]);
    }
  }

  /** A round thing: a flower's eye, a bud, a cabbage's heart. */
  ball(at, r, color, { age = [0.4, 0.3], squash = 1, seg = 8, rings = 5, from, top } = {}) {
    const c = rgb(color), t2 = rgb(top ?? color);
    const rows = [];
    for (let j = 0; j <= rings; j++) {
      const b = (j / rings) * Math.PI;
      rows.push(Array.from({ length: seg }, (_, k) => {
        const a = (k / seg) * Math.PI * 2;
        const f = (1 + Math.cos(b)) / 2;
        return this.vert(new Vector3(at.x + Math.sin(b) * Math.cos(a) * r, at.y + Math.cos(b) * r * squash, at.z + Math.sin(b) * Math.sin(a) * r), c.map((x, i) => (x + (t2[i] - x) * f) * (0.65 + 0.35 * f)), from ?? at, age);
      }));
    }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) {
      const n = (k + 1) % seg;
      this.idx.push(rows[j][k], rows[j][n], rows[j + 1][n], rows[j][k], rows[j + 1][n], rows[j + 1][k]);
    }
  }

  /** Petals round a centre whose face looks along `yaw`/`pitch` (pitch PI/2 is straight up). */
  flower(at, { petals, len, wid, color, tip, eye, eyeR, open = 0.25, droop = 0.3, pitch = Math.PI / 2, yaw = 0, age = [0.6, 0.25], rows = 1, segs = 3, cup = 0.3 }) {
    const start = this.pos.length / 3;
    const o = new Vector3();
    for (let j = 0; j < rows; j++) for (let i = 0; i < petals; i++) {
      const a = ((i + j * 0.5) / petals) * Math.PI * 2;
      this.leaf(o, a, open + j * 0.35, { len: len * (1 - j * 0.18), wid, color, tip, droop, cup, segs, age, shape: (t) => Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8)) });
    }
    if (eye) this.ball(new Vector3(0, eyeR * 0.3, 0), eyeR, eye, { squash: 0.55, seg: 8, rings: 4, age, from: o });
    // Tip the whole flower to look where it looks.
    const tilt = Math.PI / 2 - pitch;
    const ax = new Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    const q = new Vector3();
    for (let i = start; i < this.pos.length / 3; i++) {
      for (const arr of [this.pos, this.att]) {
        q.fromArray(arr, i * 3).applyAxisAngle(ax, tilt).add(at);
        q.toArray(arr, i * 3);
      }
    }
  }

  geometry(keepAttach = true) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    if (keepAttach) {
      g.setAttribute('attach', new BufferAttribute(new Float32Array(this.att), 3));
      g.setAttribute('age', new BufferAttribute(new Float32Array(this.age), 2));
    }
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}
