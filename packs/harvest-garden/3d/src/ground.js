// The ground and what never moves on it: earth, lawn, stepping stones, the brick wall, the furniture.
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SRGBColorSpace, Shape, ShapeGeometry, Vector3, Euler } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Growth } from './foliage.js';
import { BATH, BEDS, BENCH, GATE, HIVES, SHED, SHELF, SLAB, STONES, TREE, WALL_X, WALL_Z, inBed } from './layout.js';
import { dice, lerp } from './life.js';

const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), e = new Euler(), col = new Color();
const put = (im, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => im.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz)));
const nearStone = (x, z, pad) => STONES.some((o) => Math.hypot(o.x - x, o.z - z) < o.s * 0.92 + pad);

/** Boxes with their edges taken off, so that each catches a line of light. */
function chamfered(w, h, d, c) {
  const g = new BufferGeometry();
  const v = [], n = [], idx = [];
  const face = (pts) => {
    const a = new Vector3(...pts[0]), b = new Vector3(...pts[1]), k = new Vector3(...pts[2]);
    const nn = b.clone().sub(a).cross(k.clone().sub(a)).normalize();
    if (nn.dot(a.clone().add(b).add(k)) < 0) { pts.reverse(); nn.negate(); }
    const i = v.length / 3;
    for (const t of pts) { v.push(...t); n.push(nn.x, nn.y, nn.z); }
    for (let j = 1; j + 1 < pts.length; j++) idx.push(i, i + j, i + j + 1);
  };
  const X = w / 2, Y = h / 2, Z = d / 2;
  const S = [-1, 1];
  for (const a of S) {
    face([[a * X, -Y + c, -Z + c], [a * X, Y - c, -Z + c], [a * X, Y - c, Z - c], [a * X, -Y + c, Z - c]]);
    face([[-X + c, a * Y, -Z + c], [X - c, a * Y, -Z + c], [X - c, a * Y, Z - c], [-X + c, a * Y, Z - c]]);
    face([[-X + c, -Y + c, a * Z], [X - c, -Y + c, a * Z], [X - c, Y - c, a * Z], [-X + c, Y - c, a * Z]]);
    for (const b of S) {
      face([[a * X, b * (Y - c), -Z + c], [a * X, b * (Y - c), Z - c], [a * (X - c), b * Y, Z - c], [a * (X - c), b * Y, -Z + c]]);
      face([[a * X, -Y + c, b * (Z - c)], [a * X, Y - c, b * (Z - c)], [a * (X - c), Y - c, b * Z], [a * (X - c), -Y + c, b * Z]]);
      face([[-X + c, a * Y, b * (Z - c)], [X - c, a * Y, b * (Z - c)], [X - c, a * (Y - c), b * Z], [-X + c, a * (Y - c), b * Z]]);
      for (const t of S) face([[a * X, b * (Y - c), t * (Z - c)], [a * (X - c), b * Y, t * (Z - c)], [a * (X - c), b * (Y - c), t * Z]]);
    }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3));
  g.setIndex(idx);
  return g;
}

function lawnTexture(theme) {
  const W = 2048, H = Math.round((W * (SLAB.z1 - SLAB.z0)) / (SLAB.x1 - SLAB.x0));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const k = W / (SLAB.x1 - SLAB.x0);
  const X = (x) => (x - SLAB.x0) * k, Z = (z) => (z - SLAB.z0) * k;
  const r = dice(8);
  const base = new Color(theme.grass[2]).multiplyScalar(0.62);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, W, H);
  const blot = (x, z, rad, color, a) => {
    const gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * k);
    gr.addColorStop(0, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a;
    g.fillStyle = gr;
    g.fillRect(X(x) - rad * k, Z(z) - rad * k, rad * 2 * k, rad * 2 * k);
    g.globalAlpha = 1;
  };
  for (let i = 0; i < 260; i++) blot(r.range(SLAB.x0, SLAB.x1), r.range(SLAB.z0, SLAB.z1), r.range(0.4, 1.8), r.pick(theme.grass), r.range(0.1, 0.34));
  // Trodden earth between the stones, round the beds and over the old roots.
  for (const o of STONES) for (let i = 0; i < 3; i++) blot(o.x + r.range(-0.15, 0.15), o.z + r.range(-0.15, 0.15), r.range(0.3, 0.5), '#6b4e34', 0.42);
  for (let i = 0; i < 60; i++) { const a = r.range(0, 6.3); const d = r.range(0.3, 1.9); blot(TREE.x + Math.cos(a) * d, TREE.z + Math.sin(a) * d, r.range(0.3, 0.6), '#4f3a28', 0.45); }
  for (const b of BEDS) for (let i = 0; i < 46; i++) { const t = r.range(0, 6.3); const u = Math.cos(t) * 1.85, v = Math.sin(t) * 1.05; blot(b.x + u * Math.cos(b.a) + v * Math.sin(b.a), b.z - u * Math.sin(b.a) + v * Math.cos(b.a), 0.35, '#5a4029', 0.4); }
  for (let i = 0; i < 42000; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,240,190,0.07)';
    g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  return t;
}

export class Ground {
  constructor(nodes, leafMats) {
    this.group = new Group();
    this.leafMats = leafMats;
    const r = dice(3);
    const add = (o, x, z, a = 0, y = 0, k = 1) => {
      const c = o.clone();
      c.position.set(x, y, z);
      c.rotation.y = a;
      c.scale.setScalar(k);
      c.traverse((n) => n.isMesh && (n.castShadow = n.receiveShadow = true));
      this.group.add(c);
      return c;
    };
    add(nodes.slab, 0, 0);
    add(nodes.plinth, 0, 0);
    add(nodes.shed, SHED.x, SHED.z);
    add(nodes.gate, GATE.x, GATE.z);
    add(nodes.bench, BENCH.x, BENCH.z, BENCH.a);
    add(nodes.shelf, SHELF.x, SHELF.z);
    for (const h of HIVES) add(nodes.hive, h.x, h.z, h.a, 0, h.s);
    add(nodes.barrel, SHED.x + 1.85, SHED.z + 0.15);
    add(nodes.barrow, 7.55, -5.65, 2.75);
    add(nodes.pots, 3.55, -6.0, 0.5);
    add(nodes.pots, -10.2, 4.7, 2.2, 0, 1.1);
    add(nodes.pots, GATE.x + 1.85, -6.05, 3.9, 0, 0.85);
    add(nodes.crate, -9.3, 5.6, 0.4);
    add(nodes.crate, -6.35, -5.95, -0.2);
    add(nodes.crate, -6.4, -5.9, 0.35, 0.385, 0.92);
    add(nodes.birdbath, BATH.x, BATH.z);
    const ladder = add(nodes.ladder, TREE.x + 1.45, TREE.z - 0.75, -0.95);
    ladder.rotation.order = 'YXZ';
    ladder.rotation.x = -0.36;
    // Baskets by the cart, for what doesn't fit in it.
    this.heap = [];
    for (const [x, z, k] of [[-1.05, 1.5, 1.05], [-1.75, 1.1, 0.88], [3.05, 1.85, 0.78]]) {
      add(nodes.basket, x, z, r.range(0, 6), 0, k);
      for (let i = 0; i < 24; i++) { const a = i * 2.4, d = Math.sqrt((i % 12) / 12) * 0.2 * k; this.heap.push({ p: new Vector3(x + Math.cos(a) * d, (0.14 + 0.012 * i) * k, z + Math.sin(a) * d), ride: false }); }
    }
    BEDS.forEach((b) => add(nodes.bed, b.x, b.z, b.a));
    this.soil = BEDS.map((b) => {
      const o = add(nodes.bed_soil, b.x, b.z, b.a + (r.chance(0.5) ? Math.PI : 0));
      let mat;
      o.traverse((n) => { if (n.isMesh) { mat ??= n.material.clone(); n.material = mat; } });
      return mat;
    });

    // The lawn's top: one rounded sheet, painted.
    const sh = new Shape();
    const { x0, x1, z0, z1, r: rad } = SLAB;
    sh.moveTo(x0 + rad, z0);
    sh.lineTo(x1 - rad, z0);
    sh.absarc(x1 - rad, z0 + rad, rad, -Math.PI / 2, 0);
    sh.lineTo(x1, z1 - rad);
    sh.absarc(x1 - rad, z1 - rad, rad, 0, Math.PI / 2);
    sh.lineTo(x0 + rad, z1);
    sh.absarc(x0 + rad, z1 - rad, rad, Math.PI / 2, Math.PI);
    sh.lineTo(x0, z0 + rad);
    sh.absarc(x0 + rad, z0 + rad, rad, Math.PI, Math.PI * 1.5);
    const top = new ShapeGeometry(sh, 10);
    const pos = top.attributes.position, uv = top.attributes.uv, nor = top.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getY(i);
      uv.setXY(i, (x - x0) / (x1 - x0), (z - z0) / (z1 - z0));
      pos.setXYZ(i, x, 0.004, z);
      nor.setXYZ(i, 0, 1, 0);
    }
    const ix = top.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    this.lawn = new Mesh(top, new MeshStandardMaterial({ roughness: 0.95 }));
    this.lawn.receiveShadow = true;
    this.group.add(this.lawn);

    this.stones(r);
    this.wall(r);
    this.grass(r);
  }

  stones(r) {
    const shapes = [0, 1, 2].map((k) => {
      const g = new CylinderGeometry(0.9, 1, 0.16, 7 + k, 1);
      const pos = g.attributes.position;
      const rr = Array.from({ length: 10 }, () => r.range(0.78, 1.12));
      for (let i = 0; i < pos.count; i++) {
        const a = Math.atan2(pos.getZ(i), pos.getX(i));
        const f = rr[Math.round(((a + Math.PI) / (Math.PI * 2)) * (7 + k)) % (7 + k)];
        pos.setX(i, pos.getX(i) * f);
        pos.setZ(i, pos.getZ(i) * f);
      }
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      return flat;
    });
    const mat = new MeshStandardMaterial({ roughness: 0.82 });
    shapes.forEach((g, k) => {
      const mine = STONES.filter((_, i) => i % 3 === k);
      const im = new InstancedMesh(g, mat, mine.length);
      mine.forEach((o, i) => {
        put(im, i, o.x, 0.012, o.z, r.range(-0.05, 0.05), o.a, r.range(-0.05, 0.05), o.s, r.range(0.35, 0.6), o.s * r.range(0.85, 1.05));
        im.setColorAt(i, col.set(r.pick(['#a79c8b', '#968b7c', '#b3a897', '#8c8377', '#a0917c'])).multiplyScalar(r.range(0.85, 1.08)));
      });
      im.castShadow = im.receiveShadow = true;
      this.group.add(im);
    });
  }

  wall(r) {
    const L = 0.44, H = 0.148, D = 0.24;
    const rows = 12;
    const bricks = [], caps = [];
    const run = (x0, z0, x1, z1, height, a) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.round(len / L);
      for (let i = 0; i <= n; i++) {
        const t = (i + 0.5) / n;
        const h = height(t);
        for (let k = 0; k < rows; k++) {
          const f = (i + (k % 2 ? 0.5 : 0)) / n;
          if (f > 1.001 || (k + 0.6) * H > h) continue;
          bricks.push([lerp(x0, x1, f), (k + 0.5) * H, lerp(z0, z1, f), a]);
        }
        if (i < n) caps.push([lerp(x0, x1, t), h, lerp(z0, z1, t), a, Math.atan2(height(t + 0.5 / n) - height(t - 0.5 / n), len / n)]);
      }
    };
    const full = () => rows * H;
    run(-WALL_X, WALL_Z, GATE.x - 1.42, WALL_Z, full, 0);
    run(GATE.x + 1.42, WALL_Z, WALL_X, WALL_Z, full, 0);
    // The side walls sweep down toward the viewer.
    const sweep = (t) => rows * H * (t < 0.3 ? 1 : 0.24 + 0.76 * (0.5 + 0.5 * Math.cos(((t - 0.3) / 0.7) * Math.PI)));
    run(-WALL_X, WALL_Z, -WALL_X, 2.6, sweep, Math.PI / 2);
    run(WALL_X, WALL_Z, WALL_X, 2.6, sweep, Math.PI / 2);
    const mat = new MeshStandardMaterial({ roughness: 0.9 });
    const im = new InstancedMesh(chamfered(L - 0.02, H - 0.018, D, 0.014), mat, bricks.length);
    bricks.forEach(([x, y, z, a], i) => {
      put(im, i, x, y, z, r.range(-0.015, 0.015), a + r.range(-0.03, 0.03), r.range(-0.02, 0.02), r.range(0.95, 1.02), 1, r.range(0.96, 1.06));
      const old = r();
      col.set(r.pick(['#a8563c', '#b56546', '#9a4c36', '#c07853', '#8a4534', '#b8694a'])).multiplyScalar(r.range(0.78, 1.08));
      if (old > 0.93) col.lerp(new Color('#d9c9b0'), 0.45);
      if (y < 0.3) col.lerp(new Color('#5c6b3a'), r.range(0, 0.42));
      im.setColorAt(i, col);
    });
    const cap = new InstancedMesh(chamfered(L * 1.02, 0.1, D * 1.55, 0.025), mat, caps.length);
    caps.forEach(([x, y, z, a, tilt], i) => {
      put(cap, i, x, y + 0.04, z, 0, a + r.range(-0.02, 0.02), a ? -tilt : tilt, r.range(0.97, 1.02));
      cap.setColorAt(i, col.set('#c5b8a0').multiplyScalar(r.range(0.8, 1.05)));
    });
    // Mortar, just inside the bricks' faces.
    const mortar = new MeshStandardMaterial({ color: '#8f8272', roughness: 1 });
    const slabs = [];
    const back = (x0, x1) => { const g = new BoxGeometry(x1 - x0, rows * H - 0.02, D - 0.035); g.translate((x0 + x1) / 2, (rows * H) / 2, WALL_Z); slabs.push(g); };
    back(-WALL_X - 0.1, GATE.x - 1.35);
    back(GATE.x + 1.35, WALL_X + 0.1);
    for (const x of [-WALL_X, WALL_X]) for (let i = 0; i < 21; i++) {
      const t = (i + 0.5) / 21;
      const g = new BoxGeometry(D - 0.035, sweep(t) - 0.08, 9.2 / 21 + 0.002);
      g.translate(x, (sweep(t) - 0.08) / 2, lerp(WALL_Z, 2.6, t));
      slabs.push(g);
    }
    const mo = new Mesh(mergeGeometries(slabs), mortar);
    for (const o of [im, cap, mo]) { o.castShadow = o.receiveShadow = true; this.group.add(o); }
  }

  grass(r) {
    const g = new Growth();
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, d = 0.085 * Math.sqrt(i / 7);
      const lean = r.range(0.1, 0.5), h = r.range(0.1, 0.19), w = 0.013;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const c = Math.cos(a + 1.3) * w, k = Math.sin(a + 1.3) * w;
      const v = (px, py, pz, b) => g.vert(new Vector3(px, py, pz), [b, b, b], new Vector3(), [0, 0]);
      const A = v(x - c, 0, z - k, 0.42), B = v(x + c, 0, z + k, 0.42);
      const mx = x + Math.cos(a) * lean * h * 0.3, mz = z + Math.sin(a) * lean * h * 0.3;
      const C = v(mx - c * 0.8, h * 0.55, mz - k * 0.8, 0.85), D = v(mx + c * 0.8, h * 0.55, mz + k * 0.8, 0.85);
      const E = v(x + Math.cos(a) * lean * h, h, z + Math.sin(a) * lean * h, 1.25);
      g.idx.push(A, B, D, A, D, C, C, D, E);
    }
    const geo = g.geometry(false);
    const spots = [];
    const step = 0.162;
    for (let x = SLAB.x0 + 0.1; x < SLAB.x1; x += step) for (let z = SLAB.z0 + 0.1; z < SLAB.z1; z += step) {
      const px = x + r.range(-0.09, 0.09), pz = z + r.range(-0.09, 0.09);
      const cx = Math.max(SLAB.x0 + SLAB.r, Math.min(SLAB.x1 - SLAB.r, px)), cz = Math.max(SLAB.z0 + SLAB.r, Math.min(SLAB.z1 - SLAB.r, pz));
      if (Math.hypot(px - cx, pz - cz) > SLAB.r - 0.03) continue;
      if (inBed(px, pz, 0.02) >= 0 || nearStone(px, pz, 0.02)) continue;
      if (Math.abs(px - SHED.x) < SHED.w / 2 && Math.abs(pz - SHED.z) < SHED.d / 2) continue;
      const d = Math.hypot(px - TREE.x, pz - TREE.z);
      if (d < 0.75 || (d < 2.4 && r() > (d - 0.6) / 1.9)) continue;
      const trod = nearStone(px, pz, 0.16) ? 0.45 : 1;
      if (r() > 0.3 + trod * 0.7) continue;
      spots.push([px, pz, trod]);
    }
    // Shuffled, so that a slower machine drawing fewer thins the lawn evenly.
    for (let i = spots.length - 1; i > 0; i--) { const j = r.int(i + 1); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    const im = new InstancedMesh(geo, this.leafMats.grass, spots.length);
    const blade = new Float32Array(spots.length * 2);
    this.tufts = spots.map(([x, z, trod], i) => {
      const long = inBed(x, z, 0.22) >= 0 || Math.abs(z - WALL_Z) < 0.45 ? 1.35 : 1;
      const k = r.range(0.75, 1.25) * long * (0.6 + 0.4 * trod);
      put(im, i, x, 0, z, 0, r.range(0, 6.3), 0, k * r.range(0.9, 1.2), k, k);
      blade[i * 2] = r();
      blade[i * 2 + 1] = r();
      return [r(), r.range(0.8, 1.18)];
    });
    im.geometry.setAttribute('aBlade', new InstancedBufferAttribute(blade, 2));
    im.receiveShadow = true;
    im.frustumCulled = false;
    this.grassMesh = im;
    this.group.add(im);

    // Daisies and clover come up through it.
    const f = new Growth();
    f.stem([new Vector3(0, 0, 0), new Vector3(0.01, 0.17, 0)], 0.006, 0.005, '#6f8a3c', { seg: 3 });
    f.flower(new Vector3(0.01, 0.17, 0), { petals: 7, len: 0.05, wid: 0.032, color: '#ffffff', eye: '#f2bf3a', eyeR: 0.018, open: 0.15, segs: 2 });
    const fg = f.geometry(false);
    const at = [];
    for (let k = 0; k < 26; k++) {
      const cx = r.range(SLAB.x0 + 1, SLAB.x1 - 1), cz = r.range(-5.5, SLAB.z1 - 0.5);
      for (let i = 0; i < 7; i++) {
        const x = cx + r.range(-0.5, 0.5), z = cz + r.range(-0.4, 0.4);
        if (inBed(x, z, 0.08) < 0 && !nearStone(x, z, 0) && Math.abs(x) < 11 && z < 7.1 && Math.hypot(x - TREE.x, z - TREE.z) > 1.7 && !(Math.abs(x - SHED.x) < 1.4 && z < -4.6)) at.push([x, z]);
      }
    }
    const fm = new InstancedMesh(fg, this.leafMats.grass, at.length);
    const fb = new Float32Array(at.length * 2);
    at.forEach(([x, z], i) => {
      put(fm, i, x, 0, z, 0, r.range(0, 6.3), 0, r.range(0.75, 1.3));
      fm.setColorAt(i, col.set(r.pick(['#ffffff', '#ffffff', '#ffe3ec', '#fff3c9'])));
      fb[i * 2] = r();
      fb[i * 2 + 1] = r();
    });
    fm.geometry.setAttribute('aBlade', new InstancedBufferAttribute(fb, 2));
    fm.receiveShadow = true;
    fm.frustumCulled = false;
    this.daisies = fm;
    this.group.add(fm);
  }

  dress(theme) {
    this.lawn.material.map?.dispose();
    this.lawn.material.map = lawnTexture(theme);
    this.lawn.material.needsUpdate = true;
    const pal = theme.grass.map((c) => new Color(c));
    this.tufts.forEach(([a, k], i) => this.grassMesh.setColorAt(i, col.copy(pal[Math.floor(a * 3)]).multiplyScalar(k * 1.18)));
    this.grassMesh.instanceColor.needsUpdate = true;
    this.soilColor = new Color(theme.soil);
    this.soil.forEach((x) => x.color.copy(this.soilColor));
    this.daisies.visible = true;
  }

  density(k) {
    this.grassMesh.count = Math.floor(this.tufts.length * k);
  }

  /** Darkens each bed's earth by how wet it is, 0 to 1. */
  wet(levels) {
    levels.forEach((w, i) => {
      this.soil[i].color.copy(this.soilColor).multiplyScalar(1 - 0.5 * w);
      this.soil[i].roughness = 0.95 - 0.4 * w;
    });
  }
}
