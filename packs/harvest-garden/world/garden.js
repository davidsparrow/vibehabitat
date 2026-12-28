// The Harvest Garden drawn flat, for machines without a graphics chip (boot.js picks; the 3D one is
// ../3d). A world that is not a tour. Six beds inside a wall fill with plants as the
// journey goes on, bed by bed, seed to fruit. Each agent is a gardener, kept by its tag: it comes
// in at the gate, works the growing bed, and leaves by the gate when the agent goes. A crew
// agent is a smaller helper in its lead's colours, its hat band the colour of its job, working
// beside its lead. Each tool call shows as what the gardener does: digs for an edit, looks at a
// leaf for a read, shades its eyes for a search, waters for a command, takes a messenger bird for
// a web call, waves in help for a crew agent, holds a seed packet while it plans. It nods when it
// talks, raises a hand when it waits for you, slumps when its turn failed, and rests on the bench
// when it is done. A shower passes over the beds while tests run. Pests sit on a plant while
// problems are open and fly off when they clear. Nothing grows and nobody moves while the car is
// stopped; the lamp by the gate blinks amber when someone waits for you, red when blocked.
// Arrival is the harvest: the baskets fill and the cart rolls out of the gate, and a jar of it
// joins the shelf on the wall. The garden keeps its jars from one session to the next.
// No words anywhere: the display's HUD says what is going on.
//
// `create(canvas, host)` returns what boot.js drives, which are VibeHabitatWorld's handlers;
// `host` is { save(data), sendStats(stats) }. Themes are the pack's variants.
window.HarvestGarden2D = { create: function (canvas, host) {
  'use strict';
  var W = 1600;
  var H = 900;
  var BEDS = 6;
  var BED_Y = 520;
  var BED_W = 190;
  var BED_H = 120;
  var BED_X0 = 150;
  var BED_GAP = 36;
  var PLANTS_PER_BED = 5;
  var GATE_X = 1500;
  // The lamp is the garden's only "someone is waiting" cue, and attention stays in view: it stands
  // by the gate, and steps in from the edge when a narrow, tall or very wide frame crops the drawing.
  var LAMP_X = GATE_X - 90;
  var LAMP_Y = 160;
  var LAMP_INSET = 36;     // from the lamp's head to the frame's edge, at the least
  var HUD_TOP = 72;        // CSS px across the top of the frame where the display keeps its top bar

  var THEMES = {
    vegetables: { leaf: '#4f8a3c', leafDark: '#2f5a26', fruit: '#e0563c', bloom: '#f2c14e', soil: '#5a3d26' },
    flowers: { leaf: '#5c9a4a', leafDark: '#355f2c', fruit: '#d9497a', bloom: '#f5d76e', soil: '#5e4028' },
    orchard: { leaf: '#3f7f3a', leafDark: '#2a5527', fruit: '#e85d3b', bloom: '#f8e3f0', soil: '#56402a' },
    'night-garden': { leaf: '#3c6b4a', leafDark: '#233f2b', fruit: '#f2b84b', bloom: '#cfe6ff', soil: '#3b2b1e' },
  };
  var SKY = {
    dawn: ['#7f8fc2', '#f3c19a'], morning: ['#8fbce8', '#e6eef7'], day: ['#7fb2ea', '#d9e8f5'], golden: ['#8a97c7', '#ffc47c'],
    sunset: ['#6a6ca6', '#ff9c6b'], dusk: ['#374070', '#a890b6'], night: ['#0c1230', '#1c2650'],
  };

  var ctx = canvas.getContext('2d');
  var manifest = null;
  var prefs = { lowGpu: false, fps: 60 };
  var mode = 'tour';
  var state = null;
  var snapshot = null;
  var theme = THEMES.vegetables;

  var growth = 0;          // 0..BEDS*PLANTS_PER_BED, how many plant-stages exist: follows progress, never shrinks mid-journey
  var sway = 0;            // wind, from the car's speed
  var v = 0;
  var time = 0;
  var anim = 0;            // runs only while the car moves: gestures are drawn from it, so they hold still when it stops
  var MAX_GARDENERS = 7;
  var MAX_JARS = 24;
  var BENCH_X = 52;
  var BENCH_SEAT_Y = BED_Y + BED_H - 5;   // knee height above the lawn the gardeners stand on
  var SHIRTS = ['#3d6ea5', '#a5533d', '#5d8a4a', '#8a5aa5'];
  var BANDS = { copilot: '#7a5c36', nav: '#5b8fd6', eng: '#e08a3c', qa: '#9b6bd6', comms: '#3cb5a5', ops: '#8a8f98', crew: '#c9a227' };
  // What a gardener does for each kind of tool call.
  var ACTS = { edit: 'dig', read: 'inspect', search: 'look', run: 'water', web: 'perch', delegate: 'wave', plan: 'plan', other: 'kneel' };
  var ACT_MIN = 1.4;        // seconds a call shows for, however quick it was

  var gardeners = [];      // one per agent: { tag, parent, role, status, x, targetX, kneel, act, actUntil, busy, talkAt, leaving, shirt }
  var shirtsGiven = 0;
  var birds = [];          // messengers for web calls: { tag, t }
  var puffs = [];          // soil thrown up by digging
  var jars = [];           // one per harvest, kept between sessions: { theme }
  var lastHarvestKey = null;
  var drops = [];          // watering drops
  var rain = 0;            // 0..1 shower strength (verifying)
  var cloudX = -400;
  var pests = [];          // { bed, plant, x, y, wing }
  var lamp = 0;
  var harvest = 0;         // 0..1 baskets filled and cart out
  var butterflies = [];
  var worldKey = null;

  var running = false;
  var raf = 0;
  var timer = 0;
  var last = 0;
  var fps = 0;
  var fpsFrames = 0;
  var fpsAt = 0;
  var seedRand = 1;
  function rnd() { seedRand = (seedRand * 16807) % 2147483647; return seedRand / 2147483647; }

  for (var i = 0; i < 3; i++) butterflies.push({ x: 300 + i * 400, y: 300 + i * 40, t: i * 2 });

  var view = {
    onInit: function (init) {
      manifest = init.manifest;
      prefs = init.prefs;
      mode = init.mode;
      var kept = init.store && typeof init.store === 'object' ? init.store : {};
      jars = Array.isArray(kept.jars) ? kept.jars.slice(-MAX_JARS) : [];
      lastHarvestKey = typeof kept.lastKey === 'string' ? kept.lastKey : null;
    },
    onState: function (st) {
      state = st;
      theme = THEMES[st.variantId] || THEMES.vegetables;
      if (worldKey !== st.worldKey) {
        worldKey = st.worldKey;
        seedRand = (st.seed || 1) % 2147483646 + 1;
        growth = st.progress * BEDS * PLANTS_PER_BED;
        harvest = st.behavior === 'arrived' ? 1 : 0;
        pests = [];
      }
    },
    onSnapshot: function (snap) { snapshot = snap; reconcile(snap); },
    onEvent: function (e) {
      var g = e.type === 'join' && e.agent ? ensure(e.agent) : find(e.tag);
      if (!g) return;
      if (e.type === 'tool') startAct(g, e.tool, true);
      else if (e.type === 'talk') g.talkAt = anim;
      else if (e.type === 'status' && e.agent) g.status = e.agent.status;
    },
    onPrefs: function (p) { prefs = p; resize(); },
    onMode: function (m) { mode = m; },
    onStart: function () { running = true; resize(); resume(); },
    onStop: function () { running = false; pause(); },
    onCapture: function () { return canvas; },
  };

  function cruiseSpeed() { return manifest && manifest.cruiseSpeed ? manifest.cruiseSpeed : 12; }
  function pause() { cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0; }
  function resume() {
    if (!running || raf || timer || document.hidden) return;
    last = performance.now();
    next();
  }
  function next() {
    // Work Mode gets four frames a second: next to nothing, but a world that says nothing is taken for hung.
    var wait = mode === 'work' ? 238 : prefs.fps === 30 ? 16 : 0;
    if (wait) timer = setTimeout(function () { timer = 0; raf = requestAnimationFrame(frame); }, wait);
    else raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else resume(); });
  window.addEventListener('resize', resize);
  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1) * (prefs.lowGpu ? 0.75 : 1);
    canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    var dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000));
    last = now;
    tick(dt);
    draw();
    fpsFrames++;
    if (now - fpsAt > 1000) {
      fps = Math.round((fpsFrames * 1000) / (now - fpsAt));
      fpsFrames = 0;
      fpsAt = now;
      host.sendStats({ fps: fps, pixelRatio: window.devicePixelRatio || 1, speed: v * cruiseSpeed() });
    }
    next();
  }

  function bedX(i) { return BED_X0 + i * (BED_W + BED_GAP); }

  function find(tag) {
    for (var i = 0; i < gardeners.length; i++) if (gardeners[i].tag === tag) return gardeners[i];
    return null;
  }

  // The crew as the display tells it, or, from a display too old to tell it, one gardener per agent at work.
  function crewOf(snap) {
    if (snap.crew) return snap.crew;
    var list = [];
    for (var i = 0; i < Math.min(3, snap.activity.agentsWorking); i++) list.push({ tag: 'w' + i, role: 'copilot', status: 'working' });
    return list;
  }

  // The agent's gardener, made at the gate if it has none and there is room for one more.
  function ensure(a) {
    var g = find(a.tag);
    if (!g) {
      if (gardeners.filter(function (x) { return !x.leaving; }).length >= MAX_GARDENERS) return null;
      var lead = a.parent ? find(a.parent) : null;
      g = { tag: a.tag, x: GATE_X - 40, targetX: GATE_X - 40, kneel: 0, act: null, actUntil: 0, busy: false, talkAt: -9, leaving: false, shirt: lead ? lead.shirt : SHIRTS[shirtsGiven++ % SHIRTS.length] };
      gardeners.push(g);
    }
    g.leaving = false;
    g.parent = a.parent;
    g.role = a.role;
    g.status = a.status;
    return g;
  }

  // One gardener per agent: newcomers come in at the gate, those gone walk out of it.
  function reconcile(snap) {
    var present = {};
    crewOf(snap).forEach(function (a) {
      present[a.tag] = true;
      var g = ensure(a);
      if (!g) return;
      // A call in flight that no beat announced (the world started mid-call) still shows.
      g.busy = !!a.tool;
      if (a.tool && !g.act) startAct(g, a.tool, false);
    });
    gardeners.forEach(function (g) { if (!present[g.tag]) g.leaving = true; });
  }

  function startAct(g, tool, fresh) {
    g.act = ACTS[tool] || 'kneel';
    g.actUntil = time + ACT_MIN;
    if (fresh && tool === 'web' && !birds.some(function (b) { return b.tag === g.tag; })) birds.push({ tag: g.tag, t: 0 });
  }

  // Where each gardener goes: a lead to its bed, its crew beside it, the finished to the bench, the gone to the gate.
  function place(activeBed) {
    var leads = 0;
    var resting = 0;
    var crewAt = {};
    gardeners.forEach(function (g) {
      if (g.leaving) { g.targetX = GATE_X - 20; return; }
      if ((g.status === 'done' || g.status === 'idle') && !g.act) { g.targetX = BENCH_X + 34 * resting++; return; }
      var lead = g.parent ? find(g.parent) : null;
      if (lead && !lead.leaving) {
        var k = (crewAt[lead.tag] = (crewAt[lead.tag] || 0) + 1);
        g.bed = lead.bed === undefined ? activeBed : lead.bed;
        g.targetX = bedX(g.bed) + BED_W / 2 + (k % 2 ? 1 : -1) * (40 + 34 * Math.ceil(k / 2));
        return;
      }
      g.bed = Math.max(0, activeBed - leads);
      g.targetX = bedX(g.bed) + BED_W / 2 + (leads % 2 ? 30 : -30);
      leads++;
    });
  }

  function tick(dt) {
    var st = state;
    var snap = snapshot;
    time += dt;
    var stopped = snap ? snap.motion.stopped : st ? ['scenic-stop', 'pull-over', 'arrived', 'parked'].indexOf(st.behavior) >= 0 : true;
    if (!stopped) anim += dt;
    var want = stopped || !st ? 0 : Math.max(0.2, st.targetSpeed);
    v += Math.max(-2 * dt, Math.min(0.8 * dt, want - v));
    if (v < 0.01 && want === 0) v = 0;
    sway = v;

    var a = snap ? snap.activity : null;
    var problems = !!a && (a.warning || a.errorIntensity > 0.3);
    var verifying = !!a && a.state === 'VERIFYING';

    // Growth follows the journey, and only while the car moves.
    if (st && !stopped) growth = Math.max(growth, Math.min(BEDS * PLANTS_PER_BED, st.progress * BEDS * PLANTS_PER_BED));

    // Gardeners: each walks to its place, then does what its agent is doing. All hold still while the car is stopped.
    var activeBed = Math.min(BEDS - 1, Math.floor(growth / PLANTS_PER_BED));
    place(activeBed);
    gardeners.forEach(function (g) {
      if (g.act && !g.busy && time > g.actUntil) g.act = null;
      if (stopped) return;
      var dx = g.targetX - g.x;
      var kneels = g.act && g.act !== 'look' && g.act !== 'wave' && g.act !== 'plan' && g.act !== 'perch';
      // A stroll, but a gardener with the whole garden to cross hurries, so a short visit still arrives.
      var pace = g.leaving ? 110 : Math.max(140, Math.min(340, Math.abs(dx) * 0.8));
      if (Math.abs(dx) > 2) { g.x += Math.sign(dx) * Math.min(Math.abs(dx), pace * dt); g.kneel = Math.max(0, g.kneel - 2 * dt); }
      else g.kneel += ((kneels || (g.status === 'working' && !g.act) ? 1 : 0) - g.kneel) * Math.min(1, 3 * dt);
      // Water for a command, soil for an edit.
      if (g.act === 'water' && g.kneel > 0.5 && Math.random() < 12 * dt) drops.push({ x: g.x + 30, y: BED_Y + BED_H - 40, vx: 30 + Math.random() * 40, vy: -40, life: 0.8 });
      if (g.act === 'dig' && g.kneel > 0.5 && Math.random() < 8 * dt) puffs.push({ x: g.x + 28, y: BED_Y + BED_H - 6, vx: (Math.random() - 0.3) * 60, vy: -80 - Math.random() * 60, life: 0.6 });
    });
    gardeners = gardeners.filter(function (g) { return !(g.leaving && Math.abs(g.x - g.targetX) <= 2); });

    if (!stopped) {
      drops.forEach(function (d) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 420 * dt; d.life -= dt; });
      puffs.forEach(function (d) { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 380 * dt; d.life -= dt; });
      birds.forEach(function (b) { b.t += dt; if (b.t > 1.2 && b.t < 2.2 && find(b.tag) && find(b.tag).act === 'perch') b.t = Math.min(b.t, 1.9); });
    }
    drops = drops.filter(function (d) { return d.life > 0 && d.y < BED_Y + BED_H; });
    puffs = puffs.filter(function (d) { return d.life > 0; });
    birds = birds.filter(function (b) { return b.t < 3.4 && find(b.tag); });

    // A shower while tests run.
    rain += ((verifying ? 1 : 0) - rain) * Math.min(1, dt * 1.2);
    cloudX = verifying || rain > 0.05 ? cloudX + (60 + 40 * v) * dt : -400;
    if (cloudX > W + 400) cloudX = -400;

    // Pests while problems are open, on the plants that exist.
    var wantPests = problems ? Math.min(4, 1 + Math.round((a.errorIntensity || 0) * 3)) : 0;
    while (pests.length < wantPests && growth > 0) {
      var p = Math.floor(Math.random() * Math.min(BEDS * PLANTS_PER_BED, Math.ceil(growth)));
      pests.push({ bed: Math.floor(p / PLANTS_PER_BED), plant: p % PLANTS_PER_BED, wing: Math.random() * 6, fly: 0 });
    }
    pests.forEach(function (p) { if (pests.indexOf(p) >= wantPests) p.fly += dt * 1.4; });
    pests = pests.filter(function (p) { return p.fly < 1; });

    // Harvest on arrival; back to seedlings on a refuel.
    if (st && st.behavior === 'arrived') {
      harvest = Math.min(1, harvest + 0.2 * dt);
      // A full cart puts up one jar for the shelf, once for each journey.
      if (harvest >= 1 && worldKey && lastHarvestKey !== worldKey) {
        lastHarvestKey = worldKey;
        jars = jars.concat([{ theme: st.variantId }]).slice(-MAX_JARS);
        host.save({ jars: jars, lastKey: lastHarvestKey });
      }
    }
    else if (st && st.progress < 0.05) { harvest = Math.max(0, harvest - 0.5 * dt); if (harvest === 0 && growth > st.progress * BEDS * PLANTS_PER_BED + 1) growth = st.progress * BEDS * PLANTS_PER_BED; }

    butterflies.forEach(function (b) { b.t += dt * (0.6 + v * 0.6); b.x += Math.sin(b.t) * 40 * dt + v * 10 * dt; b.y += Math.cos(b.t * 1.7) * 30 * dt; if (b.x > W + 40) b.x = -40; });

    lamp = a && a.state === 'BLOCKED' ? 2 : a && a.state === 'WAITING_FOR_USER' ? 1 : 0;
  }

  function draw() {
    var st = state;
    if (!ctx || !st) return;
    var cw = canvas.width;
    var ch = canvas.height;
    var scale = Math.max(cw / W, ch / H);
    var ox = (cw - W * scale) / 2;
    var oy = (ch - H * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    var tod = st.timeOfDay;
    var night = tod === 'night' || tod === 'dusk';
    var sky = SKY[tod] || SKY.day;

    // Sky, far hills, wall, lawn.
    var g = ctx.createLinearGradient(0, -H, 0, 380);
    g.addColorStop(0, sky[0]);
    g.addColorStop(1, sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(-W, -H, W * 3, H + 380);
    if (rain > 0.02 || cloudX > -300) cloud(cloudX, 120, 1 + rain * 0.4, night);
    ctx.fillStyle = night ? '#1e2e22' : '#6d9a55';
    ctx.beginPath();
    ctx.moveTo(-W, 380);
    for (var hx = -W; hx <= W * 2; hx += 100) ctx.lineTo(hx, 330 + Math.sin(hx / 260) * 30);
    ctx.lineTo(W * 2, 400);
    ctx.closePath();
    ctx.fill();
    // Garden wall with a gate on the right.
    ctx.fillStyle = night ? '#4a3a30' : '#a08870';
    ctx.fillRect(-W, 300, W * 3, 110);
    ctx.fillStyle = night ? '#3b2d25' : '#8a7460';
    for (var bx = -W; bx < W * 2; bx += 70) for (var by = 300; by < 410; by += 28) ctx.fillRect(bx + ((by / 28) % 2 ? 35 : 0), by, 64, 22);
    ctx.fillStyle = '#2b2b2b';
    ctx.fillRect(GATE_X - 60, 300, 120, 110);
    ctx.fillStyle = night ? '#54432f' : '#9c7a4b';
    for (var gi = 0; gi < 5; gi++) ctx.fillRect(GATE_X - 52 + gi * 24, 304, 10, 104);
    // Lawn.
    ctx.fillStyle = night ? '#1f3324' : '#5a7a3a';
    ctx.fillRect(-W, 410, W * 3, H);
    ctx.fillStyle = night ? '#24392a' : '#648845';
    for (var lx = -W; lx < W * 2; lx += 120) ctx.fillRect(lx, 700, 60, 8);

    // The shelf of jars on the wall, one per harvest, newest by the lamp (clear of its post).
    jars.forEach(function (j, k) {
      var jx = LAMP_X - 44 - k * 24;
      var t = THEMES[j.theme] || THEMES.vegetables;
      ctx.fillStyle = night ? '#3b2d25' : '#7a5c36';
      ctx.fillRect(jx - 4, 296, 24, 4);
      ctx.fillStyle = t.fruit;
      ctx.fillRect(jx, 278, 16, 18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(jx + 3, 281, 3, 11);
      ctx.fillStyle = night ? '#6b5a3a' : '#c9a227';
      ctx.fillRect(jx - 1, 274, 18, 5);
    });

    // The bench by the wall, where finished gardeners rest.
    ctx.fillStyle = night ? '#4a3a2a' : '#8a6a45';
    ctx.fillRect(BENCH_X - 30, BENCH_SEAT_Y, 126, 6);
    ctx.fillRect(BENCH_X - 24, BENCH_SEAT_Y + 6, 6, BED_Y + BED_H + 10 - BENCH_SEAT_Y - 6);
    ctx.fillRect(BENCH_X + 84, BENCH_SEAT_Y + 6, 6, BED_Y + BED_H + 10 - BENCH_SEAT_Y - 6);

    // Lamp by the gate, kept inside what the frame shows and below the HUD's top bar: the post
    // shortens if the lamp has to come down.
    var cssPx = cw / Math.max(1, window.innerWidth);
    var lampX = Math.min(LAMP_X, (cw - ox) / scale - LAMP_INSET);
    var lampY = Math.min(380, Math.max(LAMP_Y, (HUD_TOP * cssPx - oy) / scale + LAMP_INSET));
    var lampOn = lamp && Math.sin(time * 6) > 0;
    ctx.fillStyle = '#2b2f36';
    ctx.fillRect(lampX - 4, lampY + 20, 8, 420 - lampY - 20);
    ctx.fillRect(lampX - 16, lampY + 10, 32, 14);
    ctx.fillStyle = lamp === 2 ? (lampOn ? '#ff4d4d' : '#5a1d1d') : lamp === 1 ? (lampOn ? '#ffbf47' : '#5f4a1c') : night ? '#ffe9b3' : '#3a4150';
    ctx.beginPath();
    ctx.arc(lampX, lampY, 12, 0, Math.PI * 2);
    ctx.fill();
    if (lampOn || (night && !lamp)) {
      var lg = ctx.createRadialGradient(lampX, lampY, 8, lampX, lampY, 220);
      lg.addColorStop(0, lamp === 2 ? 'rgba(255,77,77,0.35)' : lamp === 1 ? 'rgba(255,191,71,0.35)' : 'rgba(255,233,179,0.25)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lampX - 225, lampY - 225, 450, 450);
    }

    // Beds and plants.
    for (var b = 0; b < BEDS; b++) {
      var x = bedX(b);
      ctx.fillStyle = night ? '#5a4634' : '#8a6a45';
      ctx.fillRect(x - 8, BED_Y - 8, BED_W + 16, BED_H + 16);
      ctx.fillStyle = theme.soil;
      ctx.fillRect(x, BED_Y, BED_W, BED_H);
      for (var p = 0; p < PLANTS_PER_BED; p++) {
        var stage = Math.max(0, Math.min(1, growth - (b * PLANTS_PER_BED + p)));
        if (stage <= 0) continue;
        plant(x + 24 + p * ((BED_W - 48) / (PLANTS_PER_BED - 1)), BED_Y + BED_H - 18, stage, b * 7 + p);
      }
    }
    pests.forEach(function (p) {
      var px = bedX(p.bed) + 24 + p.plant * ((BED_W - 48) / (PLANTS_PER_BED - 1)) + 8;
      var py = BED_Y + BED_H - 70 - p.fly * 260;
      ctx.fillStyle = 'rgba(40, 30, 20, ' + (1 - p.fly) + ')';
      ctx.beginPath();
      ctx.ellipse(px, py, 5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px - 7 + Math.sin(time * 30 + p.wing) * 2, py - 3, 4, 2);
      ctx.fillRect(px + 3 - Math.sin(time * 30 + p.wing) * 2, py - 3, 4, 2);
    });

    // Gardeners, the crew in front of their leads.
    gardeners.filter(function (g) { return !g.parent; }).concat(gardeners.filter(function (g) { return g.parent; })).forEach(function (gd, i) { gardener(gd, BED_Y + BED_H + 10, i); });
    birds.forEach(bird);

    // Water drops and soil.
    ctx.fillStyle = 'rgba(120, 190, 255, 0.9)';
    drops.forEach(function (d) { ctx.fillRect(d.x, d.y, 3, 5); });
    ctx.fillStyle = theme.soil;
    puffs.forEach(function (d) { ctx.fillRect(d.x, d.y, 4, 4); });

    // Harvest: baskets by the gate and the cart.
    for (var k = 0; k < 4; k++) basket(GATE_X - 240 + k * 50, 690, Math.max(0, Math.min(1, harvest * 4 - k)));
    cart(GATE_X - 90 + harvest * 420, 640, harvest);

    // Butterflies by day; fireflies by night.
    butterflies.forEach(function (bf) {
      ctx.fillStyle = night ? 'rgba(255, 240, 160, ' + (0.5 + 0.5 * Math.sin(bf.t * 3)) + ')' : theme.bloom;
      var wing = Math.abs(Math.sin(bf.t * 9)) * 8 + 2;
      if (night) { ctx.beginPath(); ctx.arc(bf.x, bf.y, 3, 0, Math.PI * 2); ctx.fill(); return; }
      ctx.beginPath();
      ctx.ellipse(bf.x - wing / 2, bf.y, wing / 2, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(bf.x + wing / 2, bf.y, wing / 2, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Rain.
    if (rain > 0.02) {
      ctx.strokeStyle = 'rgba(170, 200, 240, ' + 0.5 * rain + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (var r = 0; r < 90 * rain; r++) {
        var rx = ((r * 173 + time * 240) % (W + 200)) - 100;
        var ry = (r * 97 + time * 700) % 900;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 22);
      }
      ctx.stroke();
    }

    // Shade for the time of day.
    if (night) { ctx.fillStyle = 'rgba(8, 10, 22, 0.3)'; ctx.fillRect(-W, -H, W * 3, H * 3); }
    else if (tod === 'golden' || tod === 'sunset') { ctx.fillStyle = 'rgba(255, 150, 70, 0.1)'; ctx.fillRect(-W, -H, W * 3, H * 3); }
  }

  function plant(x, y, stage, seed) {
    var lean = Math.sin(time * 1.6 + seed) * 6 * (0.3 + sway);
    var h = 10 + stage * 70;
    ctx.strokeStyle = theme.leafDark;
    ctx.lineWidth = 3 + stage * 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.5, y - h * 0.6, x + lean, y - h);
    ctx.stroke();
    ctx.fillStyle = theme.leaf;
    var leaves = 1 + Math.floor(stage * 4);
    for (var i = 0; i < leaves; i++) {
      var t = (i + 1) / (leaves + 1);
      var ly = y - h * t;
      var lx = x + lean * t;
      var side = i % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(lx + side * 9, ly, 11, 5, side * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (stage > 0.6) {
      ctx.fillStyle = theme.bloom;
      ctx.beginPath();
      ctx.arc(x + lean, y - h, 4 + (stage - 0.6) * 10, 0, Math.PI * 2);
      ctx.fill();
    }
    if (stage > 0.85 || harvest > 0) {
      ctx.fillStyle = theme.fruit;
      ctx.beginPath();
      ctx.arc(x + lean - 8, y - h * 0.55, 6, 0, Math.PI * 2);
      ctx.arc(x + lean + 7, y - h * 0.4, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // A gardener at its place, in the pose for what its agent is doing; a crew agent is smaller.
  function gardener(g, y, i) {
    var resting = (g.status === 'done' || g.status === 'idle') && !g.act && !g.leaving && Math.abs(g.x - g.targetX) <= 2;
    var waiting = g.status === 'waiting' && !g.leaving;
    var failed = g.status === 'error' && !g.leaving;
    var kneel = resting ? 0 : g.kneel;
    var nod = anim - g.talkAt < 0.5 ? Math.abs(Math.sin((anim - g.talkAt) * 12)) * 3 : 0;
    var bob = g.act === 'dig' ? Math.sin(anim * 5 + i) * 3 * kneel : 0;
    ctx.save();
    // Seated, the hips rest on the bench: 34 above the feet in the gardener's own frame.
    ctx.translate(g.x, resting ? BENCH_SEAT_Y + 34 : y);
    if (g.parent) ctx.scale(0.8, 0.8);
    var top = -70 + kneel * 24 + bob + (failed ? 6 : 0);
    ctx.fillStyle = g.shirt;
    ctx.fillRect(-12, top, 24, 36);
    ctx.fillStyle = '#2f3139';
    if (resting) {
      // Sitting on the bench, legs forward and down to the lawn.
      ctx.fillRect(-12, top + 36, 30, 8);
      ctx.fillRect(14, top + 36, 8, y - BENCH_SEAT_Y);
    } else {
      ctx.fillRect(-12, top + 36, 10, kneel > 0.5 ? 10 : 30);
      ctx.fillRect(2, top + 36, 10, 30);
    }
    var head = top - 10 + nod + (failed ? 4 : 0);
    ctx.fillStyle = '#e8c9a6';
    ctx.beginPath();
    ctx.arc(0, head, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9c27a';
    ctx.fillRect(-15, head - 12, 30, 6);
    ctx.fillRect(-9, head - 20, 18, 9);
    ctx.fillStyle = BANDS[g.role] || BANDS.crew;
    ctx.fillRect(-9, head - 13, 18, 3);
    // The arm: what the gardener is doing.
    var hand = waiting ? [10, -44] : failed || resting ? [12, 30] : arm(g, kneel, i);
    ctx.strokeStyle = '#e8c9a6';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, top + 8);
    ctx.lineTo(hand[0], top + hand[1]);
    ctx.stroke();
    tool(g, hand[0], top + hand[1]);
    ctx.restore();
  }

  // Where the hand goes for each act, from the shoulder's frame.
  function arm(g, kneel, i) {
    switch (g.act) {
      case 'dig': return [26, 26 + kneel * 10 + Math.sin(anim * 12 + i) * 8];
      case 'inspect': return [32, 12];
      case 'look': return [4, -14];
      case 'perch': return [34, 2];
      case 'wave': return [18 + Math.sin(anim * 8) * 8, -34];
      case 'plan': return [20, 14];
      case 'water': return [28, 20];
      default: return [24 + kneel * 6, 22 + kneel * 10];
    }
  }

  // What the hand holds.
  function tool(g, hx, hy) {
    if (g.act === 'dig') { ctx.fillStyle = '#9aa0a8'; ctx.fillRect(hx - 2, hy, 4, 12); }
    else if (g.act === 'water') {
      ctx.fillStyle = '#7f8c99';
      ctx.fillRect(hx - 6, hy - 4, 16, 14);
      ctx.fillRect(hx + 10, hy - 2, 10, 3);
    } else if (g.act === 'plan') { ctx.fillStyle = theme.bloom; ctx.fillRect(hx - 5, hy - 8, 10, 14); }
  }

  // A messenger bird for a web call: flies in to the gardener's hand, waits there, then flies off.
  function bird(b) {
    var g = find(b.tag);
    if (!g) return;
    var s = g.parent ? 0.8 : 1;
    var hx = g.x + 34 * s;
    var hy = BED_Y + BED_H + 10 + (-70 + g.kneel * 24 + 2) * s - 6;
    var x, y;
    if (b.t < 1.2) { var k = b.t / 1.2; x = hx - 260 * (1 - k); y = hy - 220 * (1 - k) * (1 - k); }
    else if (b.t < 2.2) { x = hx; y = hy; }
    else { var o = (b.t - 2.2) / 1.2; x = hx + 300 * o; y = hy - 260 * o; }
    var flap = b.t < 1.2 || b.t >= 2.2 ? Math.sin(anim * 30) * 5 : 0;
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x - 10, y - 4 - flap, 8, 3);
    ctx.fillRect(x + 2, y - 4 - flap, 8, 3);
    ctx.fillStyle = '#e0a03c';
    ctx.fillRect(x + 7, y - 1, 4, 2);
  }

  function basket(x, y, fill) {
    ctx.fillStyle = '#9c7a4b';
    ctx.fillRect(x, y, 36, 26);
    ctx.fillStyle = '#7a5c36';
    ctx.fillRect(x, y, 36, 4);
    if (fill > 0) {
      ctx.fillStyle = theme.fruit;
      for (var i = 0; i < Math.round(fill * 5); i++) { ctx.beginPath(); ctx.arc(x + 6 + i * 6, y - 2, 4, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  function cart(x, y, fill) {
    ctx.fillStyle = '#7a5c36';
    ctx.fillRect(x, y, 110, 50);
    ctx.fillStyle = '#4b4f58';
    ctx.fillRect(x + 6, y + 6, 98, 38);
    if (fill > 0) { ctx.fillStyle = theme.fruit; ctx.fillRect(x + 6, y + 6 + 38 * (1 - Math.min(1, fill)), 98, 38 * Math.min(1, fill)); }
    ctx.fillStyle = '#111';
    [x + 22, x + 88].forEach(function (wx) { ctx.beginPath(); ctx.arc(wx, y + 54, 13, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#7a5c36';
    ctx.fillRect(x + 110, y + 20, 40, 6);
  }

  function cloud(x, y, size, night) {
    ctx.fillStyle = night ? 'rgba(60, 70, 90, 0.9)' : 'rgba(225, 232, 240, 0.95)';
    [[0, 0, 70], [60, -20, 60], [120, 0, 70], [60, 20, 50]].forEach(function (c) { ctx.beginPath(); ctx.arc(x + c[0] * size, y + c[1] * size, c[2] * size, 0, Math.PI * 2); ctx.fill(); });
  }

  return view;
} };
