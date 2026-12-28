import { videoProgress, videoScene, type FootageManifest } from '../../../core/footage';
import type { ClientPrefs, DisplayMode, TourSnapshot } from '../../../core/protocol';
import type { RendererStats, RenderState } from '../../../core/renderState';
import { h } from '../../ui/dom';
import type { World } from '../World';
import { VideoTour } from './VideoTour';

export interface VideoWorldOptions {
  /** The footage, its clip names already URLs this display can play. */
  footage: FootageManifest;
  /** A clip could not play: the app gives the video up and shows the chosen stage. */
  onFault(detail: string): void;
}

/**
 * The video tour as a World: footage of the drive with the car composited in, played in place of a drawn stage.
 * The host brings the footage (`vibehabitat.footage.dir` in VS Code, `?footage=` in the demo). The car on video has
 * two speeds, cruise and stopped, so this world reads only the snapshot: driving, stopped, on a break or arrived, and
 * how far the journey is for footage that builds up. Footage that belongs to a pack stands in for that pack's world.
 */
export class VideoWorld implements World {
  readonly id = 'video' as const;
  readonly el = h('div', { class: 'world world-video' });
  private readonly tour: VideoTour;
  private footage: FootageManifest;
  private cruiseSpeed = 0;
  private mode: DisplayMode;
  private reducedMotion: boolean;
  private running = false;

  constructor(prefs: ClientPrefs, opts: VideoWorldOptions) {
    this.mode = prefs.mode;
    this.reducedMotion = prefs.reducedMotion;
    this.footage = opts.footage;
    this.tour = new VideoTour(opts.footage, opts.onFault);
    this.tour.setActive(false);
    this.el.append(this.tour.el);
    this.tour.show(videoScene(undefined));
  }

  /** Speed in m/s for the engine sound; the video keeps no frame count of its own. */
  get stats(): RendererStats {
    return { fps: 0, pixelRatio: 0, speed: this.tour.speed * this.cruiseSpeed };
  }

  setFootage(footage: FootageManifest): void {
    this.footage = footage;
    this.tour.setFootage(footage);
  }

  setState(state: RenderState): void {
    this.cruiseSpeed = state.pack.cruiseSpeed;
  }

  setSnapshot(snapshot: TourSnapshot): void {
    this.tour.setProgress(videoProgress(snapshot));
    this.tour.show(videoScene(snapshot, !!this.footage.break));
  }

  setPrefs(prefs: ClientPrefs): void {
    this.reducedMotion = prefs.reducedMotion;
    this.sync();
  }

  setMode(mode: DisplayMode): void {
    this.mode = mode;
    this.sync();
  }

  start(): void {
    this.running = true;
    this.sync();
  }

  stop(): void {
    this.running = false;
    this.sync();
  }

  capture(): HTMLCanvasElement {
    return this.tour.capture();
  }

  dispose(): void {
    this.tour.dispose();
    this.el.remove();
  }

  /** The video pauses while the tour is hidden (Work mode) or motion is reduced, and picks up where it was. */
  private sync(): void {
    this.tour.setActive(this.running && this.mode !== 'work' && !this.reducedMotion);
  }
}
