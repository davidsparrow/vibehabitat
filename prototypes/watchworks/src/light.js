// The hall's light: sun through tall windows, softboxes for the metal to reflect, dust in the beams.
import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator, PlaneGeometry, PointLight, Points, PointsMaterial, Scene, ShaderMaterial, SphereGeometry, SpotLight, Vector3 } from 'three';

// sun: colour, strength; sky: window colour and glow; fill; lamps: how bright the bulbs are; exposure.
const LIGHT = {
  dawn: { sun: [0xffb98f, 2.4], sky: [0xf3b9a4, 1.5], fill: [0x8d93c4, 0.35], lamps: 0.9, shaft: 0.5 },
  morning: { sun: [0xffe2b8, 4.2], sky: [0xdfeaf6, 2.0], fill: [0xa9bcd8, 0.42], lamps: 0.45, shaft: 0.75 },
  day: { sun: [0xfff3df, 4.6], sky: [0xdcecff, 2.2], fill: [0xb7c9df, 0.5], lamps: 0.3, shaft: 0.55 },
  golden: { sun: [0xffc483, 4.6], sky: [0xffd9ab, 2.1], fill: [0xa9a4ad, 0.42], lamps: 0.6, shaft: 1 },
  sunset: { sun: [0xff9a62, 3.9], sky: [0xffa97c, 1.7], fill: [0x8f7a98, 0.34], lamps: 0.85, shaft: 0.9 },
  dusk: { sun: [0x8c8fd6, 1.3], sky: [0x6d6fb4, 0.9], fill: [0x5a6296, 0.32], lamps: 1.15, shaft: 0.3 },
  night: { sun: [0x7f9cff, 1.0], sky: [0x24356b, 0.6], fill: [0x3d4a78, 0.28], lamps: 1.4, shaft: 0.22 },
};

const SUN = new Vector3(-8.5, 12.5, -9.5);

/** What the metal sees: a dark room with a few big soft lights. Metal is only as good as its reflections. */
function studio(l) {
  const s = new Scene();
  const card = (w, h, x, y, z, color, k) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  s.add(new Mesh(new SphereGeometry(30, 16, 12), new MeshBasicMaterial({ color: new Color(l.fill[0]).multiplyScalar(0.16), side: BackSide })));
  for (let i = -3; i <= 3; i++) card(2.6, 8, Math.sin(i * 0.5) * 13, 4.5, -Math.cos(i * 0.5) * 13, l.sky[0], l.sky[1] * 2.1);
  card(9, 5, -7, 12, 5, 0xfff0dc, 3.4);
  card(2.2, 11, 13, 5, 6, 0xffd7a8, 2.6);
  card(1.4, 9, -13, 3, 8, 0xcfe0ff, 2.2);
  card(14, 1.1, 0, 6, 15, 0xffe8cc, 2.4);
  card(26, 26, 0, -9, 0, 0x3a2c20, 0.5);
  return s;
}

export class Light {
  constructor(renderer, scene, materials) {
    this.scene = scene;
    this.materials = materials;
    this.pmrem = new PMREMGenerator(renderer);
    this.sun = new DirectionalLight(0xffffff, 1);
    this.sun.position.copy(SUN);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 5;
    this.hemi = new HemisphereLight(0xffffff, 0x2a211a, 1);
    // A lamp on the great movement, from over the viewer's shoulder.
    this.key = new SpotLight(0xffe6c4, 260, 26, 0.3, 0.7, 2);
    this.key.position.set(5.5, 11, 11.5);
    this.key.target.position.set(0, 3.2, 0);
    this.line = new SpotLight(0xffdcb0, 130, 24, 0.85, 1, 2);
    this.line.position.set(-2, 9.5, 9.5);
    this.line.target.position.set(0, 0.4, 5.2);
    scene.add(this.sun, this.hemi, this.key, this.key.target, this.line, this.line.target);
    this.shafts();
    this.dust();
    this.beacons();
  }

  shafts() {
    this.shaftMat = new ShaderMaterial({
      uniforms: { color: { value: new Color() }, k: { value: 0 } },
      vertexShader: 'varying float d; varying vec2 u; void main(){ d = uv.y; u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float k; varying float d; varying vec2 u; void main(){ float edge = smoothstep(0.0, 0.25, u.x) * smoothstep(1.0, 0.75, u.x); gl_FragColor = vec4(color * k * edge * pow(1.0 - d, 1.6), 1.0); }',
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const g = new Group();
    const dir = SUN.clone().normalize().multiplyScalar(-15);
    for (let i = 0; i < 11; i++) {
      const a = Math.PI / 2 - ((212 * Math.PI) / 180) * (0.5 - (i + 0.5) / 11);
      const c = new Vector3(13 * Math.cos(a), 0, -13 * Math.sin(a));
      // Only the windows the sun is behind.
      if (c.clone().normalize().dot(SUN.clone().setY(0).normalize()) < 0.35) continue;
      const side = new Vector3(Math.sin(a), 0, Math.cos(a));
      // Three upright sheets through each window, swept along the light: a beam without marching a volume.
      for (const x of [-0.56, 0, 0.56]) {
        const at = c.clone().addScaledVector(side, x);
        const pos = [];
        const uv = [];
        const v = (y, d) => {
          const q = at.clone().setY(y).addScaledVector(dir, d);
          pos.push(q.x, q.y, q.z);
          uv.push((y - 2.3) / 4.9, d);
        };
        for (const [y, d] of [[2.3, 0], [7.2, 0], [7.2, 1], [2.3, 0], [7.2, 1], [2.3, 1]]) v(y, d);
        const geo = new BufferGeometry();
        geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
        g.add(new Mesh(geo, this.shaftMat));
      }
    }
    this.shaftGroup = g;
    this.scene.add(g);
  }

  dust() {
    const n = 420;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 22, 0.8 + Math.random() * 7.5, (Math.random() - 0.5) * 18], i * 3);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    this.dustMat = new PointsMaterial({ size: 0.035, color: 0xffe2b0, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false });
    this.dustPts = new Points(geo, this.dustMat);
    this.scene.add(this.dustPts);
  }

  /** The attention cue: a glass beacon on each post of the cradle, either side of the movement. */
  beacons() {
    this.beaconMat = this.materials.led.clone();
    this.beaconLight = [];
    for (const x of [-3, 3]) {
      const dome = new Mesh(new SphereGeometry(0.19, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.beaconMat);
      dome.scale.y = 1.7;
      dome.position.set(x, 3.6, -0.1);
      const foot = new Mesh(new BoxGeometry(0.46, 0.06, 0.46), this.materials.brass);
      foot.position.set(x, 3.6, -0.1);
      const l = new PointLight(0xffa020, 0, 9, 1.6);
      l.position.set(x, 4.1, 0.5);
      this.beaconLight.push(l);
      this.scene.add(dome, foot, l);
    }
  }

  /** 0 off, 1 someone waits for you, 2 blocked. */
  setBeacon(kind, time, dt) {
    const dim = Math.max(0, Math.min(1, (this.dim ?? 0) + (kind ? dt / 2.5 : -dt / 2)));
    if (dim !== this.dim) this.level(dim);
    const on = kind ? 0.5 + 0.5 * Math.sin(time * 4.2) : 0;
    const color = kind === 2 ? 0xff2a1a : 0xff9a1a;
    this.beaconMat.color.set(kind ? 0x331100 : 0x5a3a18);
    this.beaconMat.emissive.set(color);
    this.beaconMat.emissiveIntensity = kind ? 0.6 + on * 7 : 0.05;
    // The ring round the dais answers in the same colour.
    this.materials.daislight.emissive.set(kind ? color : 0xffb765);
    this.materials.daislight.emissiveIntensity = kind ? 1.5 + on * 5 : 0.8 + this.now.lamps * 1.6;
    for (const l of this.beaconLight) {
      l.color.set(color);
      l.intensity = kind ? 14 + on * 60 : 0;
    }
  }

  set(timeOfDay) {
    const l = LIGHT[timeOfDay] ?? LIGHT.day;
    this.now = l;
    this.sun.color.set(l.sun[0]);
    this.hemi.color.set(l.fill[0]);
    this.materials.bulb.emissiveIntensity = 4 + l.lamps * 6;
    this.shaftMat.uniforms.color.value.set(l.sun[0]);
    this.scene.fog.color.set(l.sky[0]).multiplyScalar(0.09);
    this.scene.background.copy(this.scene.fog.color);
    const env = this.pmrem.fromScene(studio(l), 0.02);
    this.env?.dispose();
    this.env = env;
    this.scene.environment = env.texture;
    this.level(this.dim ?? 0);
  }

  /** Sets every light for how far the house lights are down: 0 is the working hall, 1 is all eyes on the beacons. */
  level(dim) {
    const l = this.now;
    const k = 1 - 0.78 * dim;
    this.dim = dim;
    this.sun.intensity = l.sun[1] * k;
    this.hemi.intensity = l.fill[1] * k;
    this.line.intensity = (60 + 150 * l.lamps) * k;
    this.key.intensity = (190 + 90 * l.lamps) * k;
    this.shaftMat.uniforms.k.value = l.shaft * 0.16 * k;
    this.scene.environmentIntensity = 0.62 * (1 - 0.6 * dim);
    this.materials.window.color.set(l.sky[0]).multiplyScalar(l.sky[1] * (1 - 0.88 * dim));
  }

  update(dt) {
    const a = this.dustPts.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) + dt * 0.05;
      if (y > 8.4) y = 0.8;
      a.setXYZ(i, a.getX(i) + Math.sin(y * 2 + i) * dt * 0.06, y, a.getZ(i));
    }
    a.needsUpdate = true;
  }
}
