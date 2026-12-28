// Sun, sky and the table the little garden stands on. The backdrop is painted out of focus, as if
// this were a model photographed close up in a real garden.
import { BackSide, CanvasTexture, CircleGeometry, Color, DirectionalLight, FogExp2, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { dice } from './life.js';

// sun: colour, strength, where; sky: top, bottom; far: what the blurred garden behind is made of.
const LIGHT = {
  dawn: { sun: ['#ffc09a', 2.6, [-9, 7, 6]], sky: ['#8f9fc8', '#f6cdb0'], far: ['#7a8a6a', '#c9a78a', '#ffd9b8'], hemi: ['#c9cfe6', '#8a7a62', 0.75], env: 0.55, lamps: 0.55, expose: 1.0 },
  morning: { sun: ['#ffe6bd', 4.8, [-9.5, 11, 6.5]], sky: ['#a9cbe8', '#eef0e2'], far: ['#7fa05a', '#b9cc86', '#fff3cf'], hemi: ['#d6e6f5', '#8f8a60', 0.5], env: 0.5, lamps: 0.06, expose: 1.0 },
  day: { sun: ['#ffefd2', 5.2, [-8.5, 12, 7]], sky: ['#8fc0ea', '#e6f0ee'], far: ['#6f9a52', '#a9c878', '#f6ffd9'], hemi: ['#cfe4f8', '#8a8a5c', 0.55], env: 0.55, lamps: 0.0, expose: 1.0 },
  golden: { sun: ['#ffc887', 4.4, [-12, 7.2, 5.5]], sky: ['#c9b7b0', '#ffdca6'], far: ['#a08a4a', '#e0b060', '#fff0b8'], hemi: ['#e6d6cc', '#9a7a4e', 0.7], env: 0.55, lamps: 0.4, expose: 1.02 },
  sunset: { sun: ['#ff9c66', 3.8, [-12.5, 5.2, 4]], sky: ['#8a7aa6', '#ffae7a'], far: ['#7a5a4e', '#d98a5a', '#ffd08a'], hemi: ['#c9aec0', '#7a5a4a', 0.6], env: 0.45, lamps: 0.7, expose: 1.02 },
  dusk: { sun: ['#a9a6e6', 1.7, [-8, 9, 5]], sky: ['#3c4678', '#a98fae'], far: ['#3f4a5a', '#6f6a86', '#ffd9a0'], hemi: ['#8f97c9', '#4a4a56', 0.55], env: 0.35, lamps: 1.0, expose: 1.08 },
  night: { sun: ['#a9c2ff', 1.75, [7.5, 11, 4.5]], sky: ['#0d1636', '#2c3f6c'], far: ['#1c3040', '#2f4a66', '#ffe0a0'], hemi: ['#6f86cc', '#22303a', 0.6], env: 0.3, lamps: 1.15, expose: 1.15 },
};

function wood() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const r = dice(6);
  const planks = 5;
  for (let i = 0; i < planks; i++) {
    const y = (i * 1024) / planks, h = 1024 / planks;
    const k = r.range(0.82, 1.08);
    g.fillStyle = `rgb(${112 * k},${78 * k},${52 * k})`;
    g.fillRect(0, y, 1024, h);
    for (let j = 0; j < 60; j++) {
      g.strokeStyle = r() < 0.6 ? `rgba(50,28,14,${r() * 0.3})` : `rgba(220,170,120,${r() * 0.14})`;
      g.lineWidth = 0.6 + r() * 2.4;
      const v = y + r() * h;
      g.beginPath();
      g.moveTo(0, v);
      g.bezierCurveTo(340, v + r.range(-9, 9), 680, v + r.range(-9, 9), 1024, v);
      g.stroke();
    }
    g.fillStyle = 'rgba(20,10,4,0.75)';
    g.fillRect(0, y, 1024, 3);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(7, 7);
  t.anisotropy = 8;
  return t;
}

/** The blurred garden behind: sky, soft masses of leaf, and discs of light. */
function backdrop(l, stars) {
  const W = 2048, H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const r = dice(15);
  const sky = g.createLinearGradient(0, 0, 0, H * 0.56);
  sky.addColorStop(0, l.sky[0]);
  sky.addColorStop(1, l.sky[1]);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = l.far[0];
  g.fillRect(0, H * 0.52, W, H);
  const blob = (x, y, rad, color, a, hard = 0) => {
    for (const dx of [-W, 0, W]) {
      if (x + dx < -rad || x + dx > W + rad) continue;
      const gr = g.createRadialGradient(x + dx, y, rad * hard, x + dx, y, rad);
      gr.addColorStop(0, color);
      gr.addColorStop(1, `${color}00`);
      g.globalAlpha = a;
      g.fillStyle = gr;
      g.fillRect(x + dx - rad, y - rad, rad * 2, rad * 2);
    }
    g.globalAlpha = 1;
  };
  for (let i = 0; i < 120; i++) blob(r() * W, H * r.range(0.42, 0.62), r.range(50, 150), r.chance(0.6) ? l.far[0] : l.far[1], r.range(0.25, 0.7), 0.2);
  for (let i = 0; i < 70; i++) blob(r() * W, H * r.range(0.36, 0.58), r.range(12, 38), l.far[2], r.range(0.06, stars ? 0.3 : 0.22), 0.82);
  if (stars) for (let i = 0; i < 150; i++) blob(r() * W, H * r.range(0.02, 0.4), r.range(1.5, 4.5), '#dfe8ff', r.range(0.25, 0.9), 0.3);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class Light {
  constructor(renderer, scene) {
    this.scene = scene;
    this.pmrem = new PMREMGenerator(renderer);
    this.sun = new DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 46 });
    this.sun.shadow.bias = -0.0009;
    this.sun.shadow.normalBias = 0.06;
    this.sun.shadow.radius = 1.9;
    this.hemi = new HemisphereLight(0xffffff, 0x444444, 1);
    scene.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new FogExp2(0x000000, 0.0034);

    this.dome = new Mesh(new SphereGeometry(70, 40, 24), new MeshBasicMaterial({ side: BackSide, fog: false, depthWrite: false }));
    this.dome.rotation.y = -Math.PI / 2;
    scene.add(this.dome);
    this.table = new Mesh(new CircleGeometry(46, 64).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map: wood(), roughness: 0.5, transparent: true }));
    this.table.position.y = -2.1;
    this.table.receiveShadow = true;
    // The far edge of the table melts into the blur.
    this.table.material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = length(position.xz);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vR;').replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(44.0, 21.0, vR);\n#include <opaque_fragment>');
    };
    scene.add(this.table);
    this.dim = 0;
  }

  /** How many texels a side the shadows get. (Changing the shadow *type* on the fly breaks compiled materials.) */
  sharpness(size) {
    const { shadow } = this.sun;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  set(timeOfDay) {
    const l = LIGHT[timeOfDay] ?? LIGHT.day;
    this.now = l;
    this.sun.color.set(l.sun[0]);
    this.sun.position.set(...l.sun[2]).normalize().multiplyScalar(24);
    this.sun.target.position.set(0, 0.5, -0.8);
    this.sun.position.add(this.sun.target.position);
    this.hemi.color.set(l.hemi[0]);
    this.hemi.groundColor.set(l.hemi[1]);
    this.scene.fog.color.set(l.sky[1]);
    this.dome.material.map?.dispose();
    this.dome.material.map = backdrop(l, timeOfDay === 'night' || timeOfDay === 'dusk');
    this.dome.material.needsUpdate = true;
    const s = new Scene();
    s.add(new Mesh(new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ map: this.dome.material.map, side: BackSide })));
    const env = this.pmrem.fromScene(s, 0.03);
    this.env?.dispose();
    this.env = env;
    this.scene.environment = env.texture;
    this.level(this.dim);
  }

  /** How far the day is drawn down: 0 is the working garden, 1 is all eyes on the lanterns. */
  level(dim) {
    const l = this.now;
    this.dim = dim;
    const k = 1 - 0.74 * dim;
    this.sun.intensity = l.sun[1] * k;
    this.hemi.intensity = l.hemi[2] * k;
    this.scene.environmentIntensity = l.env * (1 - 0.6 * dim);
    this.dome.material.color.setScalar(1 - 0.62 * dim);
  }
}
