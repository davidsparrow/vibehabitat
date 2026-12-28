// The Harvest Garden in 3D: a walled garden the size of a table, that grows while you work.
//
//   journey progress       six beds come up one after another; the old tree leafs, blossoms, fruits
//   agents                 a gardener each, in at the gate and out of it; hat band and scarf say the job
//   tool calls             edit digs, read looks through a glass, search shades its eyes, a command waters,
//                          web takes a robin on the hand, delegate waves someone in, plan reads a packet
//   tests running          a shower drifts from bed to bed; a rainbow when they pass
//   problems open          purple beetles on the plants, which fly off when it is mended
//   speed and stops        the wind and everyone's day; at a stop each thing comes to rest in its own time
//   waiting / blocked      the light goes down and the lanterns in the tree turn amber / red
//   arrival                the harvest: picked, carted out of the gate, and one more jar on the shelf
//
// No words, no network. Nothing is in step with anything else: see life.js. Which garden a computer
// gets, this one or the flat one, is ../../world/boot.js's business.
import { Color, FrontSide, HalfFloatType, MeshPhysicalMaterial, MeshStandardMaterial, NoToneMapping, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer, DoubleSide } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, HueSaturationEffect, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { Beds } from './beds.js';
import { Creatures } from './creatures.js';
import { foliageMaterials, uniforms } from './foliage.js';
import { Fruit } from './fruit.js';
import { Gardeners } from './gardeners.js';
import { Ground } from './ground.js';
import { Harvest, LOAD, ROLL } from './harvest.js';
import { BEDS, inBed } from './layout.js';
import { Wind, clamp, dice, smooth, span, toward } from './life.js';
import { Light } from './light.js';
import { THEMES } from './plants.js';
import { Tree } from './tree.js';
import { Weather } from './weather.js';

// What each tier spends: pixels per point, and at `most` how many in all, so a wall-sized screen does
// not sink it. The world starts at the top and steps down until it keeps up.
const TIERS = [
  { ratio: 2, most: 6.5e6, ao: true, dof: true, shadowEvery: 1, shadow: 2048, grass: 1 },
  { ratio: 1.25, most: 3.2e6, ao: true, dof: true, shadowEvery: 1, shadow: 2048, grass: 0.8 },
  { ratio: 1, most: 2e6, ao: false, dof: false, shadowEvery: 2, shadow: 1024, grass: 0.55 },
  { ratio: 0.75, most: 1.2e6, ao: false, dof: false, shadowEvery: 4, shadow: 1024, grass: 0.3, bare: true },
];
const FOV = 26;
const TRAVEL = 10;
const MAX_JARS = 24;
const HARVEST = LOAD + ROLL + 5;
const deg = Math.PI / 180;
const keyOf = (s) => `${s?.worldKey}|${s?.variantId}|${s?.timeOfDay}`;

/** `host`: { asset(path) → Blob, save(data), sendStats(stats), giveUp(why, slow) }. Returns what the display drives. */
export function create(canvas, host, lab) {
  let prefs = { fps: 60 };
  let mode = 'tour';
  let state = null;
  let snap = null;
  let running = false;
  let world = null;
  let raf = 0, timer = 0, last = 0, tier = 0, slow = 0, frames = 0, fps = 0, fpsAt = 0;
  let jars = [];
  let lastKey = null;
  let cruise = 12;
  let disposed = false;

  class Garden {
    constructor(gltf) {
      this.renderer = new WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
      this.renderer.toneMapping = NoToneMapping;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.scene = new Scene();
      this.camera = new PerspectiveCamera(FOV, 1, 2, 160);

      const std = (o) => new MeshStandardMaterial({ vertexColors: true, ...o });
      const mats = {
        matte: std({ roughness: 0.86 }), satin: std({ roughness: 0.42 }), metal: std({ roughness: 0.3, metalness: 0.9 }), cloud: std({ roughness: 1 }),
        glass: new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.24, clearcoat: 1, depthWrite: false }),
        glow: new MeshStandardMaterial({ color: 0x000000, emissive: 0xffc06a, emissiveIntensity: 1, vertexColors: false }),
      };
      for (const t of ['skin', 'shirt', 'apron', 'trousers', 'hat', 'hair', 'band', 'glove', 'boot', 'soil', 'fill', 'lid', 'wing']) mats[`tint_${t}`] = std({ roughness: { skin: 0.55, boot: 0.4, lid: 0.35, fill: 0.3, soil: 0.95, hair: 0.7 }[t] ?? 0.82, side: t === 'wing' ? DoubleSide : FrontSide });
      this.mats = mats;
      this.leafMats = foliageMaterials();
      const nodes = {};
      for (const o of [...gltf.scene.children]) nodes[o.name] = o;
      gltf.scene.traverse((o) => { if (o.isMesh) { const n = o.material.name; o.material = mats[n] ?? mats.matte; o.material.name = n; } });

      this.light = new Light(this.renderer, this.scene);
      this.ground = new Ground(nodes, this.leafMats);
      this.tree = new Tree(nodes, mats, this.leafMats);
      this.beds = new Beds(this.leafMats);
      this.fruit = new Fruit();
      this.people = new Gardeners(nodes, mats);
      this.creatures = new Creatures(nodes, mats);
      this.weather = new Weather(nodes);
      this.harvest = new Harvest(nodes);
      this.wind = new Wind();
      for (const x of [this.ground, this.tree, this.beds, this.fruit, this.people, this.creatures, this.weather, this.harvest]) this.scene.add(x.group);

      this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType, multisampling: 0 });
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.ao = new N8AOPostPass(this.scene, this.camera);
      Object.assign(this.ao.configuration, { aoRadius: 0.75, distanceFalloff: 0.8, intensity: 2.7, halfRes: true, gammaCorrection: false, color: new Color(0x120a06) });
      this.composer.addPass(this.ao);
      this.dofEffect = new DepthOfFieldEffect(this.camera, { focusRange: 7, bokehScale: 3.2, resolutionScale: 0.5 });
      this.dofEffect.target = new Vector3();
      this.dof = new EffectPass(this.camera, this.dofEffect);
      this.composer.addPass(this.dof);
      this.grade = new EffectPass(
        this.camera,
        new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: 0.3, intensity: 0.6, radius: 0.7 }),
        new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
        new HueSaturationEffect({ saturation: 0.06 }),
        new VignetteEffect({ offset: 0.3, darkness: 0.42 }),
      );
      this.smaa = new EffectPass(this.camera, new SMAAEffect());
      this.composer.addPass(this.grade);
      this.composer.addPass(this.smaa);

      this.v = 0;
      this.time = 0;
      this.clock = 0;
      this.count = 0;
      this.shot = 0;
      this.shotT = 0;
      this.call = 0;
      this.harvestT = -1;
      this.dim = 0;
      this.lag = [0, 0, 0];
      this.focus = new Vector3(0, 0.7, 0);
      this.work = 0;
      this.open();
      this.resize();
      this.frameCamera(0, true);
    }

    /** A new journey, or a new theme: everything is sown again. */
    open() {
      const id = THEMES[state?.variantId] ? state.variantId : 'vegetables';
      this.key = keyOf(state);
      this.theme = THEMES[id];
      const seed = (Math.abs(state?.seed ?? 1) % 100000) + 1;
      const r = dice(seed);
      const time = state?.timeOfDay ?? 'day';
      this.night = time === 'night' || time === 'dusk';
      this.light.set(time);
      this.ground.dress(this.theme);
      this.tree.dress(this.theme);
      this.creatures.dress(this.theme, this.night);
      this.beds.set(this.theme, seed);
      this.beds.p = undefined;
      this.fruit.set([...this.beds.fruits(r), ...this.tree.fruits(r)], r, [...this.harvest.slots, ...this.ground.heap]);
      this.harvestT = state?.behavior === 'arrived' ? HARVEST + 1 : -1;
      this.harvest.shelve(jars);
      this.mats.glow.emissiveIntensity = 0.7 + this.light.now.lamps * 3.4;
      this.focus.set(BEDS[this.bed()].x, 0.7, BEDS[this.bed()].z);
    }

    bed() {
      return Math.min(5, Math.floor(clamp(state?.progress ?? 0) * 6));
    }

    resize() {
      if (lab?.tier !== undefined && lab.tier !== this.asked) tier = this.asked = lab.tier;
      const t = TIERS[tier];
      const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
      this.renderer.setPixelRatio(Math.min(t.ratio, devicePixelRatio || 1, Math.sqrt(t.most / (w * h))));
      this.renderer.setSize(w, h, false);
      this.composer.setSize(w, h, false);
      this.light.sharpness(t.shadow);
      this.renderer.shadowMap.needsUpdate = true;   // a new, empty map can't wait for its turn
      this.ao.enabled = t.ao;
      this.dof.enabled = t.dof;
      // Whichever pass is last has to be the one that draws on the canvas.
      this.smaa.enabled = this.smaa.renderToScreen = !t.bare;
      this.grade.renderToScreen = !!t.bare;
      this.ground.density(t.grass);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    /** The camera's round. The first is the wide view: the lanterns and everyone at work are in it. */
    place(shot, drift, eye, look) {
      const { aspect } = this.camera;
      const f = this.focus;
      const s = [
        { to: [0, 1.75, -0.35], a: 0, el: 25, d: 0, wide: 12.6 },
        { to: [f.x * 0.93, 0.95, f.z * 0.93 - 0.2], a: f.x * 0.045, el: 19, d: 12.5, wide: 3.7 },
        { to: [0.2, 3.0, -0.9], a: -0.3, el: 11, d: 19, wide: 5 },
        { to: [-5.4, 1.05, -2.9], a: 0.3, el: 17, d: 14.5, wide: 4 },
        { to: [6.5, 1.05, -2.7], a: -0.34, el: 17, d: 15, wide: 4 },
        { to: [1.5, 1.5, -0.4], a: 0.1, el: 21, d: 21, wide: 6.4 },
      ][shot];
      const a = s.a + Math.sin(this.time * 0.046 + shot) * 0.12 * drift;
      const el = (s.el + Math.sin(this.time * 0.037 + shot * 2) * 1.6 * drift) * deg;
      // Far enough to have its whole width in a square or tall frame, up to a point.
      const d = Math.min(s.wide > 12 ? 58 : 30, Math.max(s.d || 27.5, s.wide / (Math.tan((FOV / 2) * deg) * aspect) + (s.wide > 12 ? 1 : 0)));
      look.set(...s.to);
      eye.set(look.x + Math.sin(a) * Math.cos(el) * d, look.y + Math.sin(el) * d, look.z + Math.cos(a) * Math.cos(el) * d);
    }

    frameCamera(dt, jump) {
      const still = prefs.noCameraMotion || prefs.reducedMotion || prefs.staticScenery;
      const HOLD = [30, 26, 22, 20, 20, 1e9];
      const order = [0, 1, 2, 1, 0, 3, 1, 4];
      const picking = this.harvestT >= 0 && this.harvestT < HARVEST;
      if (lab?.shot !== undefined) { this.leg = 0; this.at = this.was = lab.shot; this.shotT = TRAVEL; }
      else if (still) { this.at = this.was = 0; this.shotT = TRAVEL; }
      else {
        this.leg ??= 0;
        this.at ??= 0;
        this.was ??= 0;
        const move = (to) => { if (to !== this.at) { this.was = this.at; this.at = to; this.shotT = 0; } };
        if (picking && this.shotT >= TRAVEL) move(this.harvestT < LOAD + ROLL ? 5 : 0);
        else if (this.v > 0.02 || this.shotT < TRAVEL) this.shotT += dt;
        if (!picking && this.shotT > HOLD[this.at] + TRAVEL) { if (this.at === 5) move(0); else { this.leg = (this.leg + 1) % order.length; if (order[this.leg] === this.at) this.shotT = TRAVEL; else move(order[this.leg]); } }
      }
      const k = this.at === this.was ? 1 : clamp(this.shotT / TRAVEL);
      const e = k * k * k * (k * (k * 6 - 15) + 10);
      const drift = still ? 0 : 1;
      const a = (this.va ??= new Vector3()), b = (this.vb ??= new Vector3()), c = (this.vc ??= new Vector3()), d = (this.vd ??= new Vector3());
      this.place(this.was, drift, a, b);
      this.place(this.at, drift, c, d);
      a.lerp(c, e);
      b.lerp(d, e);
      // Someone needs you: back out to the wide view, where the lanterns are, and stay there.
      this.back = jump ? 0 : clamp((this.back ?? 0) + (this.call ? dt / 3 : -dt / 6));
      if (this.back > 0) {
        this.place(0, drift, c, d);
        a.lerp(c, smooth(this.back));
        b.lerp(d, smooth(this.back));
      }
      this.camera.position.copy(a);
      this.camera.lookAt(b);
      const far = a.distanceTo(b);
      this.dofEffect.target.copy(b);
      // A close-up lens has a thin slice in focus: that is what makes it look small.
      this.dofEffect.cocMaterial.focusRange = Math.max(3.6, (far - 8) * 0.62);
    }

    tick(dt) {
      const a = snap?.activity;
      const arrived = state?.behavior === 'arrived';
      const stopped = snap ? snap.motion.stopped : !state || ['scenic-stop', 'pull-over', 'arrived', 'parked'].includes(state.behavior);
      const want = stopped ? 0 : Math.max(0.25, state?.targetSpeed ?? 0.6);
      this.v += Math.max(-1.1 * dt, Math.min(0.5 * dt, want - this.v));
      if (this.v < 0.004 && want === 0) this.v = 0;
      if (arrived) this.harvestT = Math.min(HARVEST + 1, Math.max(0, this.harvestT) + dt);
      else this.harvestT = -1;
      const picking = arrived && this.harvestT < HARVEST;
      const stir = !stopped || picking;
      this.stir = stir;
      this.call = a?.state === 'BLOCKED' ? 2 : a?.state === 'WAITING_FOR_USER' ? 1 : 0;
      this.clock += dt;
      if (stir) { this.time += dt; this.quiet = 0; } else this.quiet = (this.quiet ?? 9) + dt;
      const progress = arrived ? 1 : clamp(state?.progress ?? 0);
      const bed = this.bed();

      const calm = prefs.staticScenery ? 0 : prefs.reducedMotion ? 0.3 : 1;
      const rainy = this.weather.wet.length > 0;
      this.wind.update(dt, stir ? calm * (0.5 + 0.5 * Math.max(this.v, picking ? 0.6 : 0)) * (rainy ? 1.25 : 1) : 0);
      uniforms.uTime.value += dt;
      uniforms.uWindT.value = this.wind.t;
      this.lag[0] = this.wind.power;
      this.lag[1] = toward(this.lag[1], this.lag[0], 1.6, dt);
      this.lag[2] = toward(this.lag[2], this.lag[1], 1.4, dt);
      uniforms.uWind.value.set(...this.lag.map((x) => (x < 0.003 ? 0 : x)));

      const clouds = this.weather.update(dt, { testing: a?.state === 'VERIFYING' && !stopped, stir, beds: this.beds, bed, time: this.time, light: 1 - this.dim, noRain: prefs.noWeather });
      const pass = snap?.results?.test === 'pass';
      if (pass && this.passed === false && !this.night) this.weather.rainbow();
      if (snap) this.passed = pass;
      this.beds.update(dt, progress, stir, this.wind, clouds);
      this.ground.wet(this.beds.wetness);
      this.tree.update(dt, progress, stir, this.wind, this.call, this.clock, this.light.now.lamps * (prefs.highContrast ? 1.4 : 1));

      const rolling = this.harvest.update(dt, this.harvestT);
      this.fruit.update(this.harvestT, this.harvest.matrix, (f) => { if (f.slot.ride) this.harvest.thump(); });
      if (arrived && this.harvestT > 5 && state.worldKey && lastKey !== state.worldKey) {
        // Kept at once, though the jar only appears when the cart is home.
        lastKey = state.worldKey;
        jars = [...jars, { theme: state.variantId }].slice(-MAX_JARS);
        host.save({ jars, lastKey });
        this.toShelve = true;
      }
      if (this.toShelve && (this.harvestT > LOAD + ROLL * 0.85 || !arrived)) { this.toShelve = false; this.harvest.shelve(jars, true); }

      const soil = this.theme.soil;
      const rainAt = (g) => clouds.reduce((k, c) => Math.max(k, c.k * clamp(1.3 - Math.hypot(c.x - g.x, c.z - g.z) / c.r)), 0);
      this.people.update(dt, {
        stir, bed, gate: rolling, raining: rainAt, cheering: picking ? this.harvestT : 0,
        messenger: (g) => this.creatures.messenger(g),
        dig: (g, k) => {
          const at = (g.tool && g.tip ? g.tip : g.handAt).clone();
          at.y = inBed(at.x, at.z, 0.1) >= 0 ? 0.38 : 0.05;
          this.weather.throw(at, Math.round(3 + 5 * k), soil, 0.55 + 0.35 * k);
          this.beds.nearest(at.x, at.z, 0.5)?.stem.push(g.r.range(-0.5, 0.5) * k, g.r.range(-0.5, 0.5) * k);
        },
        toss: (g) => this.weather.throw(g.tip.clone(), 9, soil, 0.6, new Vector3(Math.cos(g.a), 0.3, -Math.sin(g.a)), 1.25),
        weed: (g) => { this.weather.throw(g.handAt.clone(), 4, '#6f9440', 0.75, new Vector3(-Math.sin(g.a) * 0.8, 0.5, -Math.cos(g.a) * 0.8), 1.5); },
        brush: (g, k) => this.beds.nearest(g.x + Math.sin(g.a) * 0.6, g.z + Math.cos(g.a) * 0.6, 0.7)?.stem.push(g.r.range(-0.9, 0.9) * k, g.r.range(-0.9, 0.9) * k),
        pour: (g, d) => this.weather.pour(g.tip, new Vector3(Math.sin(g.a) * 0.75, 0.25, Math.cos(g.a) * 0.75), d),
      });
      const walkers = uniforms.uWalkers.value;
      for (let i = 0; i < 8; i++) {
        const g = this.people.list[i];
        if (g) walkers[i].set(g.x, 0, g.z, toward(walkers[i].w, 0.75, 5, dt));
        else walkers[i].w = toward(walkers[i].w, 0, 3, dt);
      }

      const petals = this.theme.tree.keep ? span(progress, 0.55, 0.7) * 0.5 : span(progress, 0.6, 0.72) * (1 - span(progress, 0.86, 0.95));
      const pests = a && (a.warning || a.errorIntensity > 0.3) && !arrived ? Math.min(7, 2 + Math.round((a.errorIntensity || 0) * 5)) : 0;
      this.creatures.update(dt, { stir: stir && !prefs.staticScenery, beds: this.beds, wind: this.wind, time: this.time, progress, rain: rainy, people: this.people.list, pests, bed, petals, dim: this.call > 0, px: this.renderer.getPixelRatio() * (innerHeight / 760) });

      const dim = clamp(this.dim + (this.call ? dt / 2.6 : -dt / 2));
      if (dim !== this.dim) { this.dim = dim; this.light.level(smooth(dim)); }
      // Follow the work: the bed that is growing, a little toward whoever is at it.
      const b = BEDS[bed];
      const at = this.people.list.filter((g) => g.bed === bed && !g.leaving && !g.seat);
      const cx = at.length ? at.reduce((x, g) => x + g.x, 0) / at.length : b.x, cz = at.length ? at.reduce((z, g) => z + g.z, 0) / at.length : b.z;
      this.focus.x = toward(this.focus.x, b.x * 0.6 + cx * 0.4, 0.35, this.v > 0 ? dt : 0);
      this.focus.z = toward(this.focus.z, b.z * 0.6 + cz * 0.4, 0.35, this.v > 0 ? dt : 0);
      this.frameCamera(dt);
    }

    render(dt) {
      if (this.count++ % TIERS[tier].shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
      this.composer.render(dt);
    }
  }

  function next() {
    if (!running || raf || timer || !world || document.hidden) return;
    // Work Mode gets four frames a second; a garden at rest with nothing to say, five; and one where
    // only the lanterns pulse does with thirty.
    const rest = !world.stir && world.quiet > 5 && world.count > 5;
    const every = mode === 'work' ? 250 : rest && !world.call && world.dim === 0 ? 200 : rest || prefs.fps === 30 ? 32 : 0;
    if (every) timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(frame); }, every - 12);
    else raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.3, Math.max(0.001, (now - last) / 1000));
    last = now;
    // At Work Mode's four frames a second, several small steps to a frame: the springs need them.
    for (let left = dt; left > 1e-4; left -= 0.1) world.tick(Math.min(0.1, left));
    world.render(dt);
    frames++;
    if (now - fpsAt > 1000) {
      fps = Math.round((frames * 1000) / (now - fpsAt));
      frames = 0;
      fpsAt = now;
      host.sendStats({ fps, pixelRatio: world.renderer.getPixelRatio(), speed: world.v * cruise });
      // It must not slow the work it shows: two slow seconds running and it spends less.
      const pace = mode !== 'work' && world.v > 0 && fps < (prefs.fps === 30 ? 22 : 40);
      slow = pace ? slow + 1 : 0;
      if (slow >= 2 && tier < TIERS.length - 1) {
        tier++;
        slow = 0;
        world.resize();
      } else if (slow >= 5 && fps < 20 && !lab) return host.giveUp(`the 3D garden ran at ${fps} frames a second`, true);
    }
    next();
  }

  /** Tells the display it is getting there, and lets the page catch up. Six silent seconds count as hung. */
  function breathe() {
    host.sendStats({ fps: 0, pixelRatio: 1, speed: 0 });
    return new Promise((ok) => setTimeout(ok, 0));
  }

  /** Everything drawn once, a few things at a time and very small, so no one frame has all the shaders to compile. */
  async function warm(w) {
    const { renderer, scene, composer } = w;
    if (renderer.extensions.has('KHR_parallel_shader_compile')) {
      // Where the browser can, they compile off to the side first, for the buffer they will be drawn into.
      renderer.setRenderTarget(composer.inputBuffer);
      await renderer.compileAsync(scene, w.camera);
      renderer.setRenderTarget(null);
    }
    const things = [];
    scene.traverse((o) => { if (o.isMesh && o.visible) things.push(o); });
    for (const o of things) o.visible = false;
    renderer.setPixelRatio(1);
    composer.setSize(96, 64, false);
    w.light.sharpness(128);
    let since = performance.now();
    for (let i = 0; i < things.length && !disposed; i += 10) {
      const few = things.slice(i, i + 10);
      for (const o of few) o.visible = true;
      renderer.shadowMap.needsUpdate = true;
      composer.render(0);
      for (const o of few) o.visible = false;
      w.ao.enabled = w.dof.enabled = false;     // once is enough for the lens; resize() puts them back
      if (performance.now() - since > 100) { await breathe(); since = performance.now(); }
    }
    for (const o of things) o.visible = true;
    if (!disposed) w.resize();
  }

  const resize = () => world?.resize();
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', next);

  const ready = (async () => {
    const data = await (await host.asset('world/garden.glb')).arrayBuffer();
    const gltf = await new GLTFLoader().parseAsync(data, '');
    if (disposed) return;
    tier = lab?.tier ?? 0;
    await breathe();
    const w = new Garden(gltf);
    canvas.addEventListener('webglcontextlost', () => { if (!disposed) host.giveUp('the graphics card dropped the 3D garden'); });
    await breathe();
    if (!disposed) await warm(w);
    if (disposed) return;
    world = w;
    if (world.key !== keyOf(state)) world.open();
    if (snap) world.people.meet(snap.crew ?? []);
    world.tick(0.001);
    world.render(0.001);
    last = performance.now();
    next();
    return world;
  })();
  return {
    ready,
    onInit(i) {
      prefs = i.prefs;
      mode = i.mode;
      cruise = i.manifest?.cruiseSpeed ?? 12;
      const kept = i.store && typeof i.store === 'object' ? i.store : {};
      jars = Array.isArray(kept.jars) ? kept.jars.slice(-MAX_JARS) : [];
      lastKey = typeof kept.lastKey === 'string' ? kept.lastKey : null;
    },
    onState(s) {
      state = s;
      if (world && world.key !== keyOf(s)) world.open();
    },
    onSnapshot(s) { snap = s; world?.people.meet(s.crew ?? []); },
    onEvent(e) { world?.people.hear(e); },
    onPrefs(p) { prefs = p; if (world) world.resize(); },
    onMode(m) { mode = m; },
    onStart() { running = true; last = performance.now(); next(); },
    onStop() { running = false; cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; },
    onCapture() { world?.render(0); return world ? canvas : undefined; },
    dispose() {
      disposed = true;
      this.onStop();
      removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', next);
      world?.renderer.dispose();
      world?.renderer.forceContextLoss();
    },
  };
}

window.HarvestGarden3D = { create };
