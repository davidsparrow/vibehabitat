import { Route } from '../../../core/geo';
import type { ClientPrefs, DisplayMode, TourSnapshot } from '../../../core/protocol';
import { mapillaryImagesUrl, parseMapillaryImage, planStreetFrames, searchStretch, sequenceSamples, type PlanOptions, type StreetFrame, type StreetImage } from '../../../core/street';
import type { RendererStats, RenderState } from '../../renderer/TourRenderer';
import { h, text } from '../../ui/dom';
import type { World } from '../World';

/**
 * The street photo drive: street-level photos along the real road, from
 * Mapillary, paced by the journey. Honest about being photographs: each frame
 * holds, pushes in a little, and dissolves to the next as the car passes where
 * it was taken. Stops hold the frame. Needs the viewer's own Mapillary client
 * token (Settings › World). A spike: it proves or disproves photoreal without
 * footage.
 */

/** How much road to plan at once, and how much planned road to keep ahead of the car. */
const WINDOW_M = 1000;
const REFILL_AT_M = 1800;
/** The first look is short, so the first photo comes up soon. */
const FIRST_M = 250;
/** Search length to begin with: short enough for a city; it grows on quiet roads. */
const FIRST_PIECE_M = 125;
/** After a failed search, wait this long before asking again. */
const RETRY_MS = 20_000;
/** Don't swap frames faster than this, even on a dense sequence. */
const MIN_HOLD_S = 0.7;
const FADE_MS = 650;

/** A failure with something useful to tell the viewer. */
class SearchError extends Error {}

type Status = 'no-token' | 'loading' | 'ok' | 'empty' | 'error';

export class StreetWorld implements World {
  readonly id = 'street' as const;
  readonly el = h('div', { class: 'world world-street' });
  private readonly layers = [h('div', { class: 'street-frame' }), h('div', { class: 'street-frame' })];
  /** The two layers dissolve inside their own stacking context, under the tint and the notes. */
  private readonly photos = h('div', { class: 'street-photos' });
  private readonly tint = h('div', { class: 'world-tint', 'aria-hidden': 'true' });
  private readonly note = h('div', { class: 'world-note' });
  private readonly credit = h('a', { class: 'world-credit', target: '_blank', rel: 'noopener noreferrer', href: 'https://www.mapillary.com/' }, 'Photos © Mapillary contributors · CC BY-SA 4.0');
  private front = 0;

  private prefs: ClientPrefs;
  private mode: DisplayMode = 'tour';
  private state?: RenderState;
  private snapshot?: TourSnapshot;
  private route?: Route;
  private routeKey = '';

  private frames: StreetFrame[] = [];
  private plannedTo = 0;
  private fetching = false;
  private retryAt = 0;
  /** Counts jumps and resets: a search that started before one is out of date. */
  private epoch = 0;
  /** The search length that last worked, metres, for the next stretch. */
  private piece = FIRST_PIECE_M;
  private readonly brightness = new Map<string, number>();
  /** Photos on their way or loaded, by URL. */
  private readonly loads = new Map<string, Promise<boolean>>();
  private shown?: StreetFrame;
  private pending?: StreetFrame;
  private shownAt = 0;

  private d = 0;
  private target = 0;
  private v = 0;
  private running = false;
  private raf = 0;
  private last = 0;
  private fps = 0;
  private fpsFrames = 0;
  private fpsAt = 0;
  private readonly onVisibility = () => (document.hidden ? this.pause() : this.resume());

  constructor(prefs: ClientPrefs) {
    this.prefs = prefs;
    this.photos.append(...this.layers);
    this.el.append(this.photos, this.tint, this.note, this.credit);
    this.layers[0].classList.add('show');
    document.addEventListener('visibilitychange', this.onVisibility);
    this.setStatus(this.token ? 'loading' : 'no-token');
  }

  private get token(): string | undefined {
    return this.prefs.worldKeys.mapillary?.trim() || undefined;
  }

  private setStatus(s: Status, detail?: string): void {
    const msg: Record<Status, string> = {
      'no-token': 'Street photos need a Mapillary client token. Settings › World.',
      loading: 'Looking for street photos…',
      ok: '',
      empty: 'No street photos on this stretch of road yet.',
      error: detail ? `Mapillary: ${detail}` : 'Mapillary could not be reached.',
    };
    text(this.note, msg[s]);
    this.el.classList.toggle('has-note', !!msg[s]);
  }

  // ------------------------------------------------------------------ world

  get stats(): RendererStats {
    return { fps: this.fps, pixelRatio: window.devicePixelRatio || 1, speed: this.v };
  }

  setState(state: RenderState): void {
    const prev = this.state;
    this.state = state;
    const geo = state.pack.geo?.route;
    if (!geo) return;
    const key = `${state.pack.id}:${geo.length}`;
    if (key !== this.routeKey) {
      this.routeKey = key;
      this.route = new Route(geo);
      this.reset();
    }
    if (!this.route) return;
    this.target = this.route.distanceFor(state.progress);
    if (!prev || prev.worldKey !== state.worldKey || this.target < this.d - 400) {
      const back = this.target < this.d;
      this.d = this.target;
      this.v = 0;
      // Planned road is only good when the car is still in it.
      if (back || this.d > this.plannedTo) this.replan();
      else this.frames = this.frames.filter((f) => f.along >= this.d - 50);
    }
    const tod = state.timeOfDay;
    this.el.dataset.tod = tod;
    this.el.dataset.weather = this.prefs.noWeather ? 'clear' : state.weather;
    void this.ensurePlanned();
  }

  private reset(): void {
    this.replan();
    this.piece = FIRST_PIECE_M;
  }

  /** Forgets the planned road and starts again from the car. */
  private replan(): void {
    this.epoch++;
    this.frames = [];
    this.pending = undefined;
    this.shown = undefined;
    this.plannedTo = this.d;
    this.retryAt = 0;
  }

  setSnapshot(snapshot: TourSnapshot): void {
    this.snapshot = snapshot;
  }

  setPrefs(prefs: ClientPrefs): void {
    const hadToken = this.token;
    this.prefs = prefs;
    if (this.token !== hadToken) {
      this.reset();
      this.setStatus(this.token ? 'loading' : 'no-token');
      void this.ensurePlanned();
    }
  }

  setMode(mode: DisplayMode): void {
    this.mode = mode;
    if (mode === 'work') this.pause();
    else this.resume();
  }

  start(): void {
    this.running = true;
    this.resume();
  }

  stop(): void {
    this.running = false;
    this.pause();
  }

  private pause(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private resume(): void {
    if (!this.running || this.raf || document.hidden || this.mode === 'work') return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  capture(): HTMLCanvasElement | undefined {
    // Photos come from another origin without CORS headers for canvases: nothing to draw.
    return undefined;
  }

  dispose(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.el.remove();
  }

  // --------------------------------------------------------------- fetching

  /** Keeps frames planned for the next stretch of road, searching Mapillary as the car advances. */
  private async ensurePlanned(): Promise<void> {
    const route = this.route;
    const token = this.token;
    if (!route || !token || this.fetching || performance.now() < this.retryAt) return;
    if (this.plannedTo >= route.length || this.plannedTo - this.d > REFILL_AT_M) return;
    const from = Math.max(this.plannedTo, this.d);
    const to = Math.min(route.length, from + (this.shown || this.frames.length ? WINDOW_M : FIRST_M));
    const epoch = this.epoch;
    this.fetching = true;
    try {
      const large = !this.prefs.lowGpu && window.innerWidth > 1400;
      const found = await searchStretch(route, from, to, (box) => this.search(mapillaryImagesUrl(box, token, { large })), { piece: this.piece });
      const opts: PlanOptions = { large, brightness: this.brightness, follow: (this.frames[this.frames.length - 1] ?? this.shown)?.sequence };
      await this.measure(sequenceSamples(route, found.images, from, to, opts));
      if (epoch !== this.epoch) return;
      this.piece = found.piece;
      this.frames.push(...planStreetFrames(route, found.images, from, to, opts));
      this.plannedTo = to;
      this.setStatus(this.frames.length || this.shown ? 'ok' : 'empty');
      this.prefetch();
    } catch (err) {
      if (epoch !== this.epoch) return;
      this.retryAt = performance.now() + RETRY_MS;
      // With photos still to show, the drive carries on and the search is tried again quietly.
      if (!this.frames.some((f) => f.along > this.d)) this.setStatus('error', err instanceof SearchError ? err.message : undefined);
    } finally {
      this.fetching = false;
    }
  }

  private async search(url: string): Promise<StreetImage[]> {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) throw new SearchError(res.status === 401 || res.status === 403 ? 'the token was refused' : res.status === 429 ? 'rate limit, trying again later' : `HTTP ${res.status}`);
    const body = (await res.json()) as { data?: unknown[] };
    return (body.data ?? []).map(parseMapillaryImage).filter((i): i is StreetImage => !!i);
  }

  /** Measures how bright each sequence is from its small thumbnails. One that can't be read stays unknown. */
  private async measure(samples: Array<{ key: string; urls: string[] }>): Promise<void> {
    await Promise.all(
      samples
        .filter((s) => !this.brightness.has(s.key))
        .map(async (s) => {
          const seen = (await Promise.all(s.urls.map(photoBrightness))).filter((b): b is number => b !== undefined);
          if (seen.length) this.brightness.set(s.key, seen.reduce((a, b) => a + b, 0) / seen.length);
        }),
    );
  }

  /** Fetches a photo into the browser's cache; false when it can't be shown. */
  private load(url: string): Promise<boolean> {
    let p = this.loads.get(url);
    if (!p) {
      const im = new Image();
      im.src = url;
      p = im.decode().then(
        () => true,
        () => false,
      );
      this.loads.set(url, p);
      if (this.loads.size > 40) this.loads.delete(this.loads.keys().next().value!);
    }
    return p;
  }

  /** Loads the next few photos the car will show, skipping those it will pass too fast to see. */
  private prefetch(): void {
    let last = this.shown?.along ?? -Infinity;
    let n = 0;
    for (const f of this.frames) {
      if (f.along < this.d || f.along - last < this.v * MIN_HOLD_S) continue;
      last = f.along;
      void this.load(f.url);
      if (++n >= 4) break;
    }
  }

  // ------------------------------------------------------------------ frame

  private readonly frame = (now: number): void => {
    this.raf = 0;
    if (!this.running) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.tick(dt, now);
    this.fpsFrames++;
    if (now - this.fpsAt > 1000) {
      this.fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsAt));
      this.fpsFrames = 0;
      this.fpsAt = now;
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private tick(dt: number, now: number): void {
    const st = this.state;
    const route = this.route;
    if (!st || !route) return;
    const stopped = this.snapshot?.motion.stopped ?? ['scenic-stop', 'pull-over', 'arrived', 'parked'].includes(st.behavior);
    const cruise = st.pack.cruiseSpeed;
    const gap = this.target - this.d;
    let want = 0;
    // Close the gap to the journey's position: at road speed normally, faster after a long time
    // hidden (the journey kept going), never creeping when the journey itself is paused.
    if (!stopped && gap > 0.5) want = Math.min(gap > 1200 ? gap / 4 : cruise * Math.max(0.35, st.targetSpeed) * 1.6, Math.max(cruise * 0.25, gap / 6));
    this.v += Math.max(-10 * dt, Math.min(5 * dt, want - this.v));
    if (this.v < 0.05 && want === 0) this.v = 0;
    this.d = Math.min(this.target, this.d + this.v * dt);
    this.el.classList.toggle('car-moving', this.v > 0.2);

    if (this.plannedTo - this.d < REFILL_AT_M) void this.ensurePlanned();

    // The latest frame the car has passed; never more than one swap per MIN_HOLD_S.
    let next: StreetFrame | undefined;
    for (const f of this.frames) {
      if (f.along <= this.d + 2) next = f;
      else break;
    }
    if (!next && !this.shown && this.frames.length) next = this.frames[0];
    if (next && next !== this.shown && !this.pending && (now - this.shownAt) / 1000 >= MIN_HOLD_S) void this.bring(next);
    // Forget frames well behind us.
    if (this.frames.length > 300) this.frames = this.frames.filter((f) => f.along >= this.d - 100);
  }

  /** Shows a photo once it has loaded, so the drive never dissolves to an empty frame. */
  private async bring(frame: StreetFrame): Promise<void> {
    this.pending = frame;
    const ok = await this.load(frame.url);
    if (this.pending !== frame) return;
    this.pending = undefined;
    if (ok) this.show(frame, performance.now());
    else this.frames = this.frames.filter((f) => f !== frame);
  }

  private show(frame: StreetFrame, now: number): void {
    const el = this.layers[1 - this.front];
    // The new photo fades in on top of the old one, which stays whole underneath: no dip to dark between them.
    el.style.transition = 'none';
    el.classList.remove('show');
    el.style.zIndex = '1';
    this.layers[this.front].style.zIndex = '0';
    el.style.backgroundImage = `url("${frame.url}")`;
    el.style.transform = 'scale(1)';
    void el.offsetWidth; // start the fade from here
    // Ken Burns: a slow push over the time the frame is likely to hold.
    el.style.transition = `opacity ${FADE_MS}ms ease, transform ${this.prefs.reducedMotion ? 0 : 6000}ms linear`;
    el.style.transform = this.prefs.reducedMotion || this.prefs.noCameraMotion ? 'scale(1)' : 'scale(1.06)';
    el.classList.add('show');
    this.front = 1 - this.front;
    this.shown = frame;
    this.shownAt = now;
    this.credit.setAttribute('href', `https://www.mapillary.com/app/?pKey=${encodeURIComponent(frame.id)}`);
    this.prefetch();
  }
}

/**
 * Mean brightness (0..255) of the lower part of a photo, where the road is: a bright sky over a black road is still
 * a dark photo. Undefined when it can't be read.
 */
async function photoBrightness(url: string): Promise<number | undefined> {
  try {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.src = url;
    await im.decode();
    const w = 32;
    const hgt = 24;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = hgt;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.drawImage(im, 0, 0, w, hgt);
    const { data } = ctx.getImageData(0, 14, w, hgt - 14);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    return sum / (data.length / 4);
  } catch {
    return undefined;
  }
}
