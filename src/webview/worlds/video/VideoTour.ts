import { nextCruise, type FootageManifest, type VideoScene } from '../../../core/footage';
import { h } from '../../ui/dom';

/** One dissolve, as in the tour builds: 1 s. */
const DISSOLVE_MS = 1000;
/** How long the car takes to slow to a crawl before a stop, and to pull away after one. */
const RAMP_MS = 2000;
/** The crawl a stop slows to before its dissolve, and the drive pulls away from (playback rate). */
const CRAWL = 0.3;

interface Ramp {
  from: number;
  to: number;
  start: number;
  done?: () => void;
}

/**
 * Plays the video tour: the drive, a stop, a break or the arrival (`videoScene`), each a playlist of clips joined by
 * 1 s dissolves on two stacked `<video>` elements. The drive cycles through the cruise stretches in road order at the
 * footage's cruise rate, or loops the one for the journey's progress when the footage has stages (`cruiseFrom`). Going to a stop it eases down to a crawl, then dissolves to the stop clip, which loops by
 * dissolving into itself; coming back it dissolves to where the drive left off and pulls away from a crawl. A stop
 * called off before its dissolve just speeds back up.
 */
export class VideoTour {
  readonly el: HTMLElement;
  private readonly vids: [HTMLVideoElement, HTMLVideoElement];
  private front = 0;
  /** What the front video shows, and which clip of that scene's playlist. */
  private showing?: VideoScene;
  private item = 0;
  /** What the app wants shown; differs from `showing` while slowing for a stop or dissolving. */
  private want: VideoScene = 'stop';
  /** Where the drive picks up after a stop. */
  private resume = { item: 0, at: 0 };
  /** The journey's progress, which picks the cruise clip of footage with stages. */
  private progress = 0;
  private rate = 1;
  private ramp?: Ramp;
  private fading = false;
  private active = true;
  private raf = 0;
  private gen = 0;

  constructor(
    private footage: FootageManifest,
    private readonly onError: (message: string) => void,
  ) {
    const make = () => {
      const v = h('video', { class: 'scene-video', 'aria-hidden': 'true' }) as HTMLVideoElement;
      v.muted = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.addEventListener('error', () => {
        if (v.getAttribute('src')) this.onError(`VibeHabitat could not play ${v.getAttribute('src')}`);
      });
      return v;
    };
    this.vids = [make(), make()];
    this.el = h('div', { class: 'scene-videos' }, ...this.vids);
  }

  /** The car's speed as a fraction of cruise, for the engine sound. */
  get speed(): number {
    return this.showing === 'drive' ? this.rate / this.footage.cruiseRate : 0;
  }

  /** New footage (the folder or its manifest changed): start again from the top. */
  setFootage(footage: FootageManifest): void {
    if (JSON.stringify(footage) === JSON.stringify(this.footage)) return;
    this.footage = footage;
    this.gen++;
    this.showing = undefined;
    this.resume = { item: 0, at: 0 };
    this.fading = false;
    this.ramp = undefined;
    this.show(this.want, true);
  }

  /** The journey's progress; footage with stages moves on to a new one when the clip on screen ends. */
  setProgress(progress: number): void {
    this.progress = progress;
  }

  /** Called with every snapshot; only a change of scene does anything. */
  show(scene: VideoScene, force = false): void {
    if (scene === this.want && this.showing && !force) return;
    this.want = scene;
    if (!this.showing) {
      this.begin(scene);
      return;
    }
    if (this.fading) return; // the end of the dissolve looks at `want` again
    if (this.showing === 'drive') {
      if (scene === 'drive') this.rampTo(this.footage.cruiseRate);
      else this.rampTo(CRAWL, () => this.leaveDrive());
      return;
    }
    if (scene === 'drive') {
      const { item, at } = this.resumeAt();
      this.dissolve('drive', item, at, CRAWL, () => this.rampTo(this.footage.cruiseRate));
    } else if (scene !== this.showing) this.dissolve(scene, 0, 0, 1);
  }

  /** Pauses while the tour is hidden (Work mode) or motion is reduced; picks up where it was. */
  setActive(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    if (on) {
      for (const v of this.vids) if (v.classList.contains('on')) v.play().catch(() => undefined);
      this.tick();
    } else {
      cancelAnimationFrame(this.raf);
      for (const v of this.vids) v.pause();
    }
  }

  /** The frame on screen, for Capture my workplace. */
  capture(): HTMLCanvasElement {
    const v = this.vids[this.front];
    const c = h('canvas') as HTMLCanvasElement;
    c.width = v.videoWidth || 1280;
    c.height = v.videoHeight || 720;
    c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height);
    return c;
  }

  dispose(): void {
    this.gen++;
    cancelAnimationFrame(this.raf);
    for (const v of this.vids) {
      v.pause();
      v.removeAttribute('src');
      v.load();
    }
    this.el.remove();
  }

  // ---------------------------------------------------------------- inside

  private playlist(scene: VideoScene): string[] {
    if (scene === 'drive') return this.footage.cruise;
    const { stop, arrival, break: pause } = this.footage;
    return [(scene === 'arrive' ? arrival : scene === 'break' ? pause : undefined) ?? stop];
  }

  /** Where the drive picks up: where it left off, unless the journey has reached another stage since. */
  private resumeAt(): { item: number; at: number } {
    if (!this.footage.cruiseFrom) return this.resume;
    const item = nextCruise(this.footage, this.resume.item, this.progress);
    return item === this.resume.item ? this.resume : { item, at: 0 };
  }

  /** The first clip: no dissolve, the drive already pulling away. */
  private begin(scene: VideoScene): void {
    const gen = this.gen;
    const v = this.vids[this.front];
    const rate = scene === 'drive' ? CRAWL : 1;
    this.showing = scene;
    this.item = scene === 'drive' ? this.resumeAt().item : 0;
    this.fading = true; // like a dissolve: a change of scene waits for the first clip
    void this.load(v, this.playlist(scene)[this.item], 0).then(() => {
      if (gen !== this.gen) return;
      this.fading = false;
      this.setRate(rate);
      v.classList.add('on', 'top');
      if (this.active) v.play().catch(() => undefined);
      if (scene === 'drive') this.rampTo(this.footage.cruiseRate);
      this.tick();
      if (this.want !== scene) this.show(this.want, true);
    });
  }

  private leaveDrive(): void {
    if (this.want === 'drive' || this.showing !== 'drive') return;
    this.resume = { item: this.item, at: this.vids[this.front].currentTime };
    this.dissolve(this.want, 0, 0, 1);
  }

  /** Dissolves the back video in over the front one, playing `item` of the scene's playlist from `at` seconds. */
  private dissolve(scene: VideoScene, item: number, at: number, rate: number, then?: () => void): void {
    const gen = this.gen;
    const back = this.vids[1 - this.front];
    const front = this.vids[this.front];
    this.fading = true;
    this.ramp = undefined;
    void this.load(back, this.playlist(scene)[item], at).then(() => {
      if (gen !== this.gen) return;
      back.playbackRate = rate;
      if (this.active) back.play().catch(() => undefined);
      back.classList.add('on', 'top');
      front.classList.remove('top');
      window.setTimeout(() => {
        if (gen !== this.gen) return;
        front.pause();
        front.classList.remove('on');
        this.front = 1 - this.front;
        this.showing = scene;
        this.item = item;
        this.rate = rate;
        this.fading = false;
        then?.();
        if (this.want !== this.showing || (this.showing === 'drive' && !this.ramp && this.rate !== this.footage.cruiseRate)) this.show(this.want, true);
      }, DISSOLVE_MS);
    });
  }

  private load(v: HTMLVideoElement, src: string, at: number): Promise<void> {
    return new Promise((resolve) => {
      const seek = () => {
        if (Math.abs(v.currentTime - at) < 0.05) return resolve();
        v.addEventListener('seeked', () => resolve(), { once: true });
        v.currentTime = at;
      };
      if (v.getAttribute('src') === src && v.readyState >= 2) return seek();
      v.addEventListener('loadeddata', seek, { once: true });
      v.setAttribute('src', src);
      v.load();
    });
  }

  private rampTo(to: number, done?: () => void): void {
    this.ramp = { from: this.rate, to, start: performance.now(), done };
  }

  private setRate(rate: number): void {
    this.rate = rate;
    for (const v of this.vids) if (v.classList.contains('on')) v.playbackRate = rate;
  }

  private tick = (): void => {
    cancelAnimationFrame(this.raf);
    if (!this.active) return;
    const now = performance.now();
    if (this.ramp) {
      const t = Math.min(1, (now - this.ramp.start) / RAMP_MS);
      const e = t * t * (3 - 2 * t);
      this.setRate(t >= 1 ? this.ramp.to : this.ramp.from + (this.ramp.to - this.ramp.from) * e);
      if (t >= 1) {
        const done = this.ramp.done;
        this.ramp = undefined;
        done?.();
      }
    }
    // Near the end of a clip, dissolve into the next one of the playlist (a single clip dissolves into itself).
    const v = this.vids[this.front];
    if (!this.fading && this.showing && v.duration && v.duration - v.currentTime <= (DISSOLVE_MS / 1000) * Math.max(v.playbackRate, 0.1) + 0.05) {
      const next = this.showing === 'drive' ? nextCruise(this.footage, this.item, this.progress) : 0;
      const ramp = this.ramp;
      this.dissolve(this.showing, next, 0, this.rate, ramp ? () => (this.ramp = { ...ramp, from: this.rate, start: performance.now() }) : undefined);
    }
    this.raf = requestAnimationFrame(this.tick);
  };
}
