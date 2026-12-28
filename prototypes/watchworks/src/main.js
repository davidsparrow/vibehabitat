// The Watchworks: a world that builds watches while you work, and one great one as the journey goes on.
//
//   line speed and stops   the belt indexes at the journey's pace and halts where the car would
//   agents                 each of the first three has a robot arm; its ring takes the agent's colour
//   tool calls             sparks at the laser; the ring of the agent's arm flashes
//   tests running          the scanner arch glows and breathes
//   problems open          the scanner goes red and tosses the watch into the bin
//   journey progress       the great movement's fifteen pieces come home from their exploded view
//   waiting / blocked      the beacons either side of it turn amber / red, and the camera backs out to show them
//
// No words, no network, no textures to load. A prototype: see README.md for what it proves.
import { CircleGeometry, Color, FogExp2, HalfFloatType, Mesh, NoToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { applyTheme, floorMaterial, makeMaterials } from './materials.js';
import { Hero } from './hero.js';
import { Light } from './light.js';
import { Line } from './line.js';

const ROLE = { copilot: 0xffb45c, nav: 0xb08cff, eng: 0x5fb8ff, qa: 0x59f2b0, comms: 0xff8fc0, ops: 0xff7a5c, crew: 0xe8e2d0 };
// What each tier spends. The world starts at the top the settings allow and steps down until it keeps up.
const TIERS = [
  { ratio: 1.5, ao: true, dof: true, shadowEvery: 1 },
  { ratio: 1, ao: true, dof: false, shadowEvery: 2 },
  { ratio: 0.75, ao: false, dof: false, shadowEvery: 4 },
  { ratio: 0.5, ao: false, dof: false, shadowEvery: 30, bare: true },
];
// The camera's round: where it stands (angle, height, distance) and what it looks at. The first is the
// wide view, the only one with the beacons always in frame.
const SHOTS = [
  { a: 0.0, y: 8.6, d: 21.5, to: [0, 2.15, 0.6], wide: true, hold: 34 },
  { a: 0.42, y: 5.4, d: 10.4, to: [0.2, 3.25, 0], hold: 24 },
  { a: -0.52, y: 4.0, d: 12.6, to: [-2.6, 1.15, 4.4], hold: 24 },
  { a: 0.5, y: 4.6, d: 11.5, to: [7.4, 1.1, 2.2], hold: 24 },
];
const TRAVEL = 9;
const FOV = 32;

const canvas = document.getElementById('watchworks');
// Set by shots.html to hold a frame for a picture; never set inside a display.
const lab = window.WATCHWORKS_LAB;

let prefs = { fps: 60 };
let mode = 'tour';
let state = null;
let snap = null;
let running = false;
let world = null;
let raf = 0;
let timer = 0;
let last = 0;
let tier = 0;
let slow = 0;
let frames = 0;
let fps = 0;
let fpsAt = 0;
const flashes = new Set();

const vt = VibeHabitatWorld.connect({
  onInit(i) { prefs = i.prefs; mode = i.mode; },
  onState(s) {
    const was = state;
    state = s;
    if (!world) return;
    if (!was || was.worldKey !== s.worldKey) world.hero.reset();
    if (!was || was.variantId !== s.variantId || was.timeOfDay !== s.timeOfDay) world.dress();
  },
  onSnapshot(s) { snap = s; },
  onEvent(e) {
    if (e.type !== 'tool') return;
    const i = crew().findIndex((c) => c.tag === e.tag);
    if (i >= 0) flashes.add(i);
  },
  onPrefs(p) { prefs = p; if (world) { tier = floorTier(); world.resize(); } },
  onMode(m) { mode = m; },
  onStart() { running = true; next(); },
  onStop() { running = false; cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; },
  onCapture() { world?.render(0); return canvas; },
});

/** The first three agents, each at its arm for as long as it is here. */
const seats = [];
function crew() {
  const now = snap?.crew ?? [];
  for (let i = 0; i < 3; i++) if (seats[i] && !now.some((a) => a.tag === seats[i])) seats[i] = undefined;
  for (const a of now) {
    if (seats.includes(a.tag)) continue;
    const free = [1, 0, 2].find((i) => !seats[i]);
    if (free === undefined) break;
    seats[free] = a.tag;
  }
  return [0, 1, 2].map((i) => now.find((a) => a.tag === seats[i]) ?? { tag: '' });
}

const floorTier = () => (lab ? lab.tier ?? 0 : prefs.lowGpu ? 2 : 0);

class Watchworks {
  constructor(gltf) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'low-power' });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene = new Scene();
    this.scene.background = new Color();
    this.scene.fog = new FogExp2(0x000000, 0.012);
    this.camera = new PerspectiveCamera(FOV, 1, 1, 70);
    this.materials = makeMaterials();
    for (const [name, m] of Object.entries(this.materials)) m.name = name;

    const nodes = {};
    for (const o of [...gltf.scene.children]) nodes[o.name] = o;
    gltf.scene.traverse((o) => { if (o.isMesh) o.material = this.materials[o.material.name] ?? this.materials.steel; });
    for (const part of [nodes.hall, nodes.hall_surfaces]) part.traverse((o) => {
      if (!o.isMesh) return;
      o.receiveShadow = true;
      // The walls would keep the sun out; the light comes through them as if they were glass.
      o.castShadow = !/brick|window|stone|bulb|led|light/.test(o.material.name);
    });
    this.floor = new Mesh(new CircleGeometry(24, 96).rotateX(-Math.PI / 2), floorMaterial());
    this.floor.receiveShadow = true;
    this.line = new Line(nodes, this.materials);
    this.hero = new Hero(nodes);
    this.scene.add(nodes.hall, nodes.hall_surfaces, this.floor, this.line.group, this.hero.group);
    this.light = new Light(this.renderer, this.scene, this.materials);

    this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new N8AOPostPass(this.scene, this.camera);
    Object.assign(this.ao.configuration, { aoRadius: 0.9, distanceFalloff: 0.6, intensity: 2.6, halfRes: true, gammaCorrection: false });
    this.composer.addPass(this.ao);
    this.dofEffect = new DepthOfFieldEffect(this.camera, { focusRange: 5, bokehScale: 2.2, resolutionScale: 0.5 });
    this.dofEffect.target = new Vector3();
    this.dof = new EffectPass(this.camera, this.dofEffect);
    this.composer.addPass(this.dof);
    this.grade = new EffectPass(
      this.camera,
      new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.25, intensity: 0.75, radius: 0.72 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
      new VignetteEffect({ offset: 0.28, darkness: 0.52 }),
    );
    this.smaa = new EffectPass(this.camera, new SMAAEffect());
    this.composer.addPass(this.grade);
    this.composer.addPass(this.smaa);

    this.v = 0;
    this.time = 0;
    this.shot = 0;
    this.shotT = 0;
    this.count = 0;
    this.eye = new Vector3();
    this.look = new Vector3();
    this.wideness = 1;
    this.dress();
    this.resize();
    this.frameCamera(0, true);
  }

  dress() {
    applyTheme(this.materials, state?.variantId);
    this.light.set(state?.timeOfDay ?? 'morning');
  }

  resize() {
    const t = TIERS[tier];
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    this.renderer.setPixelRatio(Math.min(t.ratio, devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h, false);
    this.ao.enabled = t.ao;
    this.dof.enabled = t.dof;
    // Whichever pass is last has to be the one that draws on the canvas.
    this.smaa.enabled = this.smaa.renderToScreen = !t.bare;
    this.grade.renderToScreen = !!t.bare;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Where a shot puts the camera in this frame's shape: a tall or square frame stands further back. */
  place(shot, drift, eye, look) {
    const s = SHOTS[shot];
    const need = s.wide ? 1.62 : 1.35;
    const far = Math.min(1.75, Math.max(1, need / this.camera.aspect));
    const a = s.a + Math.sin(this.time * 0.055 + shot) * 0.16 * drift;
    look.set(...s.to);
    eye.set(look.x + Math.sin(a) * s.d * far, s.y * (0.6 + 0.4 * far) + Math.sin(this.time * 0.041) * 0.35 * drift, look.z + Math.cos(a) * s.d * far);
  }

  frameCamera(dt, jump) {
    const still = prefs.noCameraMotion || prefs.reducedMotion || prefs.staticScenery;
    const calls = this.beacon > 0;
    const moving = this.v > 0.02;
    if (lab?.shot !== undefined) this.shot = lab.shot;
    else if (still) this.shot = 0;
    else if (moving) {
      this.shotT += dt;
      if (this.shotT > SHOTS[this.shot].hold + TRAVEL) {
        this.shot = (this.shot + 1) % SHOTS.length;
        this.shotT = 0;
      }
    }
    const from = lab?.shot !== undefined || still ? this.shot : (this.shot + SHOTS.length - (this.shotT < TRAVEL ? 1 : 0)) % SHOTS.length;
    const k = from === this.shot ? 1 : this.shotT / TRAVEL;
    const e = k * k * k * (k * (k * 6 - 15) + 10);
    const drift = still ? 0 : 1;
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
    this.place(from, drift, a, b);
    this.place(this.shot, drift, c, d);
    a.lerp(c, e);
    b.lerp(d, e);
    // Someone needs the user: back out to the wide view, where the beacons are, and stay there.
    this.call = jump ? 0 : Math.max(0, Math.min(1, (this.call ?? 0) + (calls ? dt / 3 : -dt / 5)));
    if (this.call > 0) {
      const w = this.call * this.call * (3 - 2 * this.call);
      this.place(0, drift, c, d);
      a.lerp(c, w);
      b.lerp(d, w);
    }
    this.eye.copy(a);
    this.look.copy(b);
    this.camera.position.copy(a);
    this.camera.lookAt(b);
    this.dofEffect.target.copy(b);
    // The nearer the camera, the thinner the slice in focus: wide is sharp to the walls, close is a macro lens.
    this.dofEffect.cocMaterial.focusRange = Math.max(4.5, (a.distanceTo(b) - 8) * 1.7);
  }

  tick(dt) {
    const a = snap?.activity;
    const stopped = snap ? snap.motion.stopped : !state;
    const arrived = state?.behavior === 'arrived';
    const want = stopped ? 0 : Math.max(0.25, state?.targetSpeed ?? 0.6);
    this.v += Math.max(-1.1 * dt, Math.min(0.5 * dt, want - this.v));
    if (this.v < 0.004 && want === 0) this.v = 0;
    this.beacon = a?.state === 'BLOCKED' ? 2 : a?.state === 'WAITING_FOR_USER' ? 1 : 0;
    this.time += dt * (this.v > 0 || arrived ? 1 : 0);
    this.clock = (this.clock ?? 0) + dt;
    const people = crew().map((c) => (c.tag ? { color: ROLE[c.role] ?? ROLE.crew, working: c.status === 'working' || c.status === 'tool' } : undefined));
    this.line.update(dt, {
      v: this.v,
      problems: !!a && (a.warning || a.errorIntensity > 0.3),
      verifying: a?.state === 'VERIFYING',
      sparks: Math.min(1, (a?.toolCalls ?? 0) / 14),
      crew: people,
      beats: flashes,
    });
    flashes.clear();
    this.hero.update(dt, arrived ? 1 : state?.progress ?? 0, arrived ? 1 : this.v);
    this.light.setBeacon(this.beacon, this.clock, dt);
    if (this.v > 0) this.light.update(dt * this.v);
    this.frameCamera(dt);
  }

  render(dt) {
    if (this.count++ % TIERS[tier].shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
    this.composer.render(dt);
  }
}

function next() {
  if (!running || raf || timer || !world || document.hidden) return;
  // Work Mode gets four frames a second; so does a world standing still with nothing to say.
  const every = mode === 'work' ? 250 : world.v === 0 && !world.beacon && world.count > 5 ? 200 : prefs.fps === 30 ? 32 : 0;
  if (every) timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(frame); }, every - 12);
  else raf = requestAnimationFrame(frame);
}

function frame(now) {
  raf = 0;
  const gap = (now - last) / 1000;
  const dt = Math.min(0.1, Math.max(0.001, gap));
  last = now;
  world.tick(dt);
  world.render(dt);
  frames++;
  if (now - fpsAt > 1000) {
    fps = Math.round((frames * 1000) / (now - fpsAt));
    frames = 0;
    fpsAt = now;
    vt.sendStats({ fps, pixelRatio: world.renderer.getPixelRatio(), speed: world.v * (vt.manifest?.cruiseSpeed ?? 12) });
    // It must not slow the work it shows: two slow seconds running and the world spends less.
    const pace = mode !== 'work' && world.v > 0 && fps < (prefs.fps === 30 ? 22 : 40);
    slow = pace ? slow + 1 : 0;
    if (slow >= 2 && tier < TIERS.length - 1) {
      tier++;
      slow = 0;
      world.resize();
    }
  }
  next();
}

async function open() {
  const glb = lab ? await (await fetch('watchworks.glb')).arrayBuffer() : await (await vt.asset('world/watchworks.glb')).arrayBuffer();
  const gltf = await new GLTFLoader().parseAsync(glb, '');
  tier = floorTier();
  world = new Watchworks(gltf);
  addEventListener('resize', () => world.resize());
  document.addEventListener('visibilitychange', next);
  if (lab) return lab.ready({ world, set: (s, n) => { state = s; snap = n; tier = floorTier(); world.hero.reset(); world.dress(); world.resize(); }, stop: () => { snap.motion.stopped = true; } });
  last = performance.now();
  // Say something before the first frame: compiling the shaders can take a slow machine seconds.
  vt.sendStats({ fps: 0, pixelRatio: 1, speed: 0 });
  next();
}

open().catch((err) => {
  console.error(err);
  vt.error(`the Watchworks could not open: ${err?.message ?? err}`);
});
