// Every surface in the Watchworks. build.py only names materials; this gives them their look, and
// paints the few textures they need on canvases (the display's CSP blocks textures inside a GLB).
import { CanvasTexture, Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** A tiling normal map from a height function h(u, v), u and v in 0..1. */
function normalMap(size, strength, height) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const ny = (at(x, y - 1) - at(x, y + 1)) * strength;
      const l = 1 / Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      img.data[i] = 127.5 + 127.5 * nx * l;
      img.data[i + 1] = 127.5 - 127.5 * ny * l;
      img.data[i + 2] = 127.5 + 127.5 * l;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return tiled(new CanvasTexture(c));
}

function tiled(t, repeat = 1) {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}

function painted(size, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = tiled(new CanvasTexture(c), repeat);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Côtes de Genève: broad shallow waves with a hair-fine grain along them. */
function stripes() {
  const r = rand(3);
  const grain = Array.from({ length: 256 }, () => r());
  const t = normalMap(256, 7, (u, v) => {
    const b = (u * 2) % 1;
    return b * (1 - b) * 0.62 + grain[Math.floor(((v + b * b * 0.25) % 1) * 255)] * 0.012;
  });
  t.repeat.set(1.35, 1.35);
  t.rotation = 0.5;
  return t;
}

/** Perlage: rows of overlapping, circular-grained spots. */
function perlage() {
  const n = 4;
  return tiled(
    normalMap(512, 5, (u, v) => {
      let best = 0;
      // The last spot laid down covers the ones before it.
      for (let j = -1; j <= n * 2; j++) {
        for (let i = -1; i <= n * 2; i++) {
          const du = u * n * 2 - i - (j % 2 ? 0.5 : 0);
          const dv = v * n * 2 - j;
          const d = Math.hypot(du, dv);
          if (d < 0.78) best = 0.16 * (1 - d) + 0.018 * Math.sin(d * 46);
        }
      }
      return best;
    }),
    0.62,
  );
}

function brick(dark) {
  const r = rand(dark ? 11 : 5);
  return painted(
    512,
    (g, s) => {
      g.fillStyle = '#4b4039';
      g.fillRect(0, 0, s, s);
      const rows = 16;
      const h = s / rows;
      const w = s / 6;
      for (let y = 0; y < rows; y++) {
        for (let x = -1; x < 7; x++) {
          const k = 0.72 + r() * 0.42;
          g.fillStyle = `rgb(${Math.round(134 * k)},${Math.round(82 * k)},${Math.round(62 * k)})`;
          const px = x * w + (y % 2 ? w / 2 : 0);
          g.fillRect(px + 2, y * h + 2, w - 4, h - 4);
          if (x === -1) continue;
          g.fillStyle = `rgba(20,14,10,${r() * 0.16})`;
          g.fillRect(px + 2 + r() * w * 0.5, y * h + 2, w * 0.4, h - 4);
        }
      }
    },
    0.42,
  );
}

function wood() {
  const r = rand(9);
  return painted(
    256,
    (g, s) => {
      g.fillStyle = '#7a5130';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 130; i++) {
        g.strokeStyle = r() > 0.5 ? `rgba(48,28,14,${r() * 0.35})` : `rgba(190,140,90,${r() * 0.2})`;
        g.lineWidth = 0.5 + r() * 2;
        const y = r() * s;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(s / 3, y + (r() - 0.5) * 16, (2 * s) / 3, y + (r() - 0.5) * 16, s, y);
        g.stroke();
      }
    },
    0.8,
  );
}

/** Stone setts in rings round the dais, with two brass inlays: the floor is a dial too. */
export function floorMaterial() {
  const size = 2048;
  const color = document.createElement('canvas');
  const rough = document.createElement('canvas');
  color.width = color.height = rough.width = rough.height = size;
  const g = color.getContext('2d');
  const q = rough.getContext('2d');
  const r = rand(21);
  g.fillStyle = '#17191d';
  g.fillRect(0, 0, size, size);
  q.fillStyle = '#0f0';
  q.fillRect(0, 0, size, size);
  const m = size / 2;
  const metre = size / 2 / 24;
  const unit = metre * 0.72;
  for (let ring = 0; ring < 31; ring++) {
    const r0 = (2 + ring) * unit;
    const count = Math.max(12, Math.round((r0 * Math.PI * 2) / (unit * 1.9)));
    for (let i = 0; i < count; i++) {
      const a0 = ((i + (ring % 2) * 0.5) / count) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / count;
      const gap = 1 / r0;
      const k = 44 + r() * 20;
      g.fillStyle = `rgb(${k + 3},${k + 1},${k})`;
      const ro = 90 + r() * 70;
      q.fillStyle = `rgb(0,${ro},0)`;
      for (const c of [g, q]) {
        c.beginPath();
        c.arc(m, m, r0 + unit - 1, a0 + gap, a1 - gap);
        c.arc(m, m, r0 + 1, a1 - gap, a0 + gap, true);
        c.fill();
      }
    }
  }
  for (const rr of [8.4, 11.3]) {
    g.strokeStyle = '#a9813f';
    q.strokeStyle = 'rgb(0,70,0)';
    g.lineWidth = q.lineWidth = metre * 0.09;
    for (const c of [g, q]) {
      c.beginPath();
      c.arc(m, m, rr * metre, 0, Math.PI * 2);
      c.stroke();
    }
  }
  const map = new CanvasTexture(color);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const roughnessMap = new CanvasTexture(rough);
  return new MeshStandardMaterial({ map, roughnessMap, roughness: 1, metalness: 0.15, envMapIntensity: 0.7 });
}

export function makeMaterials() {
  const metal = (color, roughness, extra) => new MeshStandardMaterial({ color, metalness: 1, roughness, ...extra });
  const paint = (color, roughness = 0.42) => new MeshPhysicalMaterial({ color, metalness: 0.1, roughness, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const matte = (color, roughness = 0.85, extra) => new MeshStandardMaterial({ color, metalness: 0, roughness, ...extra });
  const lit = (color, intensity) => new MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
  return {
    steel: metal(0xc6ccd6, 0.24),
    darksteel: metal(0x4a505b, 0.42),
    brass: metal(0xc79545, 0.27),
    gold: metal(0xf0bd68, 0.18),
    copper: metal(0xc9764a, 0.3),
    blued: metal(0x2346c0, 0.2),
    stripes: metal(0xb9bfca, 0.24, { normalMap: stripes() }),
    perlage: metal(0x9da3ae, 0.3, { normalMap: perlage() }),
    ruby: new MeshPhysicalMaterial({ color: 0xd1123f, roughness: 0.05, metalness: 0, clearcoat: 1, emissive: 0x7a0420, emissiveIntensity: 0.7 }),
    crystal: new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false }),
    dial: new MeshPhysicalMaterial({ color: 0x123a5a, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }),
    paint: paint(0x2f6f6a),
    paintdark: paint(0x23343a, 0.5),
    cream: paint(0xe4d9c0, 0.5),
    rubber: matte(0x15161a, 0.7),
    slat: metal(0x6a6f79, 0.5),
    stone: matte(0x8d8375, 0.8),
    brick: matte(0xffffff, 0.92, { map: brick(false) }),
    brickdark: matte(0x5b3a2c, 0.92),
    wood: matte(0xffffff, 0.62, { map: wood() }),
    box: matte(0x1f4b47, 0.55),
    boxlid: matte(0x285d57, 0.5),
    ribbon: new MeshPhysicalMaterial({ color: 0xd8a24a, roughness: 0.4, metalness: 0.3, sheen: 1 }),
    window: new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide }),
    bulb: lit(0xffd9a0, 5),
    led: lit(0x4fe0b0, 2.2),
    ledrole: lit(0x5fb8ff, 0.2),
    scanlight: lit(0x59f2b0, 0.3),
    daislight: lit(0xffb765, 1.6),
  };
}

/** The pack's variants: what the paint, the dials and the boxes are. */
export const THEMES = {
  'brass-morning': { paint: 0x2f6f6a, paintdark: 0x23343a, dial: 0x1d5c94, box: 0x1f4b47, boxlid: 0x285d57, ribbon: 0xd8a24a },
  'night-shift': { paint: 0x8a3b2a, paintdark: 0x26282f, dial: 0x101216, box: 0x3a1c1c, boxlid: 0x5a2a26, ribbon: 0xe0c08a },
  'porcelain': { paint: 0xb9c6cf, paintdark: 0x5b6b78, dial: 0xf4efe4, box: 0x2d4a7a, boxlid: 0x3b5c94, ribbon: 0xf0ece2 },
};

export function applyTheme(m, id) {
  const t = THEMES[id] ?? THEMES['brass-morning'];
  for (const [k, v] of Object.entries(t)) m[k].color = new Color(v);
  m.dial.metalness = id === 'porcelain' ? 0 : 0.55;
}
