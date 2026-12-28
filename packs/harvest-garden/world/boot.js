// One Harvest Garden, two ways to draw it. Where there is a real graphics chip it opens in 3D
// (garden3d.js, built from ../3d); anywhere else, and whenever "Low GPU mode" is on, it is the flat
// garden (garden.js). Nobody has to know or choose: this page looks at the machine and picks.
//
// The 3D garden spends less by itself when it cannot keep up. If its least is still too slow, or it
// fails, it hands over to the flat one in the middle of whatever is going on, and the machine is
// remembered for a week so the next session does not start with a stutter.
(function () {
  'use strict';
  const LOAD_MS = 15000;          // longer than this to get going and it is the flat one
  const REMEMBER_MS = 7 * 86400e3;
  const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i;

  const flat = document.getElementById('garden');
  const heard = { init: null, prefs: {}, mode: 'tour', state: null, snapshot: null, running: false };
  let store = {};                 // the jars, and which graphics chip was too slow and when
  let gpu;                        // what draws WebGL here, '' for nothing fit to
  let view = null, kind = '', canvas = flat;
  let waiting = 0;

  /** The graphics chip's name, or '' when there is no WebGL 2 or a processor only pretends to be one. */
  function chip() {
    if (gpu !== undefined) return gpu;
    gpu = '';
    try {
      const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: !window.GARDEN_LAB });
      if (gl) {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || 'unnamed');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        // GARDEN_LAB is only ever set by the tests, which have no graphics chip to try the 3D garden on.
        if (window.GARDEN_LAB || !SOFTWARE.test(name)) gpu = name;
      }
    } catch { /* no WebGL here */ }
    return gpu;
  }

  function choose() {
    if (heard.prefs.lowGpu || !window.HarvestGarden3D || !chip()) return '2d';
    const slow = store.slow;
    return slow && slow.gpu === gpu && Date.now() - slow.at < REMEMBER_MS ? '2d' : '3d';
  }

  const host = (mine) => ({
    asset: (path) => vt.asset(path),
    sendStats: (stats) => { if (kind === mine) vt.sendStats(stats); },
    save(data) { store = { ...store, ...data }; vt.save(store); },
    giveUp(why, slow) {
      if (kind !== mine) return;
      console.warn('Harvest Garden: ' + why + '; showing the flat garden instead');
      if (slow) this.save({ slow: { gpu, at: Date.now() } });
      gpu = slow ? gpu : '';
      open('2d');
    },
  });

  function open(next) {
    if (kind === next) return;
    clearInterval(waiting);
    view?.onStop();
    view?.dispose?.();
    if (canvas !== flat) canvas.remove();
    kind = next;
    flat.hidden = next === '3d';
    const link = host(next);
    if (next === '3d') {
      canvas = document.createElement('canvas');
      canvas.id = 'garden3d';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.append(canvas);
      const mine = (view = window.HarvestGarden3D.create(canvas, link, window.GARDEN_LAB));
      // Loading is not hanging: say so until there is something to see.
      const since = Date.now();
      waiting = setInterval(() => {
        vt.sendStats({ fps: 0, pixelRatio: 1, speed: 0 });
        if (Date.now() - since > LOAD_MS && !window.GARDEN_LAB) link.giveUp('the 3D garden took too long to load');
      }, 1000);
      mine.ready.then(
        () => { if (view === mine) { clearInterval(waiting); canvas.classList.add('up'); } },
        (e) => { if (view === mine) link.giveUp('the 3D garden did not start: ' + (e?.message ?? e)); },
      );
    } else {
      canvas = flat;
      view = window.HarvestGarden2D.create(canvas, link);
    }
    // Whoever takes over hears what the last one knew.
    view.onInit({ ...heard.init, prefs: heard.prefs, mode: heard.mode, store });
    if (heard.state) view.onState(heard.state);
    if (heard.snapshot) view.onSnapshot(heard.snapshot);
    if (heard.running) view.onStart();
  }

  const vt = VibeHabitatWorld.connect({
    onInit(init) {
      heard.init = init;
      heard.prefs = init.prefs;
      heard.mode = init.mode;
      store = init.store && typeof init.store === 'object' ? { ...init.store } : {};
      open(choose());
    },
    onState(state) { heard.state = state; view?.onState(state); },
    onSnapshot(snapshot) { heard.snapshot = snapshot; view?.onSnapshot(snapshot); },
    onEvent(e) { view?.onEvent(e); },
    onPrefs(prefs) {
      heard.prefs = prefs;
      const next = choose();
      if (next !== kind) open(next);
      else view?.onPrefs(prefs);
    },
    onMode(mode) { heard.mode = mode; view?.onMode(mode); },
    onStart() { heard.running = true; view?.onStart(); },
    onStop() { heard.running = false; view?.onStop(); },
    onCapture() { return view?.onCapture(); },
  });
})();
