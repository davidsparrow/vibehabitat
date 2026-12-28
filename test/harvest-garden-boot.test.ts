// Which Harvest Garden a computer gets: packs/harvest-garden/world/boot.js, run against stand-ins.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const code = readFileSync(new URL('../packs/harvest-garden/world/boot.js', import.meta.url), 'utf8');

interface View { kind: string; host: any; heard: [string, any?][]; ready: Promise<void>; load(): void; break(why: string): void }

/** A display and a machine: `gpu` is what WebGL calls itself, undefined for no WebGL 2. */
function machine(gpu: string | undefined, { store, lowGpu = false, lab }: { store?: any; lowGpu?: boolean; lab?: any } = {}) {
  const views: View[] = [];
  const maker = (kind: string) => ({
    create(_canvas: unknown, host: any) {
      let load!: () => void, fail!: (e: Error) => void;
      const ready = new Promise<void>((ok, no) => { load = ok; fail = no; });
      const view: View = { kind, host, heard: [], ready, load, break: (why) => fail(new Error(why)) };
      views.push(view);
      const hear = (name: string) => (x?: any) => void view.heard.push([name, x]);
      return { ready, ...Object.fromEntries(['onInit', 'onState', 'onSnapshot', 'onEvent', 'onPrefs', 'onMode', 'onStart', 'onStop', 'dispose'].map((n) => [n, hear(n)])), onCapture: () => kind };
    },
  });
  const element = () => {
    const el: any = { hidden: false, gone: false, attrs: {}, classList: { add: (c: string) => (el.up = c) }, setAttribute() {}, remove: () => (el.gone = true) };
    el.getContext = () => gpu && { RENDERER: 1, getExtension: () => null, getParameter: () => gpu };
    return el;
  };
  const flat = element();
  let drive: any;
  const link = { sendStats: vi.fn(), save: vi.fn(), asset: vi.fn() };
  const window: any = { HarvestGarden2D: maker('2d'), HarvestGarden3D: maker('3d'), GARDEN_LAB: lab };
  runInNewContext(code, {
    window, Date, setInterval, clearInterval, console: { warn() {} },
    document: { getElementById: () => flat, createElement: element, body: { append() {} } },
    VibeHabitatWorld: { connect: (h: any) => ((drive = h), link) },
  });
  const prefs = { lowGpu, fps: 60 };
  drive.onInit({ manifest: { cruiseSpeed: 12 }, prefs, mode: 'tour', store });
  return { views, drive, link, flat, prefs, get now() { return views[views.length - 1]; } };
}

const heardOf = (v: View, name: string) => v.heard.filter(([n]) => n === name).map(([, x]) => x);
const M4 = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version)';

describe('the Harvest Garden picks 3D or flat by itself', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('opens in 3D on a real graphics chip', () => {
    for (const gpu of [M4, 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)', 'Apple GPU', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)']) {
      const m = machine(gpu);
      expect(m.views.map((v) => v.kind), gpu).toEqual(['3d']);
      expect(m.flat.hidden).toBe(true);
    }
  });

  it('is flat without WebGL 2, on a processor pretending to be a graphics chip, and in Low GPU mode', () => {
    for (const gpu of [undefined, 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'ANGLE (Microsoft, Microsoft Basic Render Driver)']) {
      const m = machine(gpu);
      expect(m.views.map((v) => v.kind), gpu).toEqual(['2d']);
      expect(m.flat.hidden).toBe(false);
    }
    expect(machine(M4, { lowGpu: true }).now.kind).toBe('2d');
  });

  it('switches with the Low GPU setting, and the one that takes over hears everything so far', () => {
    const m = machine(M4, { store: { jars: [{ theme: 'flowers' }] } });
    m.drive.onStart();
    m.drive.onState({ worldKey: 'k', progress: 0.4 });
    m.drive.onSnapshot({ crew: [{ tag: 'a1' }] });
    m.drive.onMode('dashboard');
    m.drive.onPrefs({ ...m.prefs, lowGpu: true });
    expect(m.views.map((v) => v.kind)).toEqual(['3d', '2d']);
    expect(m.views[0].heard.slice(-2).map(([n]) => n)).toEqual(['onStop', 'dispose']);
    expect(m.now.heard.map(([n]) => n)).toEqual(['onInit', 'onState', 'onSnapshot', 'onStart']);
    expect(heardOf(m.now, 'onInit')[0]).toMatchObject({ mode: 'dashboard', prefs: { lowGpu: true }, store: { jars: [{ theme: 'flowers' }] }, manifest: { cruiseSpeed: 12 } });
    m.drive.onPrefs({ ...m.prefs, lowGpu: false });
    expect(m.now.kind).toBe('3d');
    // Any other setting only passes through.
    m.drive.onPrefs({ ...m.prefs, fps: 30 });
    expect(m.views).toHaveLength(3);
    expect(heardOf(m.now, 'onPrefs')).toHaveLength(1);
  });

  it('falls back to flat when 3D is too slow, and remembers that machine for a week', () => {
    const m = machine(M4, { store: { jars: [{ theme: 'orchard' }] } });
    m.drive.onStart();
    m.now.host.giveUp('it ran at 9 frames a second', true);
    expect(m.now.kind).toBe('2d');
    expect(heardOf(m.now, 'onStart')).toHaveLength(1);
    const kept = m.link.save.mock.calls.at(-1)![0];
    expect(kept).toMatchObject({ jars: [{ theme: 'orchard' }], slow: { gpu: M4 } });
    // The flat garden's own saves keep that note.
    m.now.host.save({ jars: [], lastKey: 'k' });
    expect(m.link.save.mock.calls.at(-1)![0]).toMatchObject({ lastKey: 'k', slow: { gpu: M4 } });
    expect(machine(M4, { store: kept }).now.kind).toBe('2d');
    expect(machine('Apple GPU', { store: kept }).now.kind).toBe('3d');
    vi.setSystemTime(Date.now() + 8 * 86400e3);
    expect(machine(M4, { store: kept }).now.kind).toBe('3d');
  });

  it('falls back to flat when 3D fails to start or takes too long, without holding it against the machine', async () => {
    const broken = machine(M4);
    broken.now.break('no such file');
    await vi.advanceTimersByTimeAsync(10);
    expect(broken.now.kind).toBe('2d');
    expect(broken.link.save).not.toHaveBeenCalled();

    const late = machine(M4);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(late.link.sendStats.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(late.now.kind).toBe('3d');
    await vi.advanceTimersByTimeAsync(12_000);
    expect(late.now.kind).toBe('2d');
    // The one that was left behind has nothing more to say.
    const said = late.link.sendStats.mock.calls.length;
    late.views[0].host.sendStats({ fps: 60 });
    late.views[0].host.giveUp('late');
    expect(late.link.sendStats.mock.calls.length).toBe(said);
    expect(late.views).toHaveLength(2);
  });
});
