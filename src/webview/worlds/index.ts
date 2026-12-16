import type { JourneyPack } from '../../core/packs';
import type { ClientPrefs, WorldId } from '../../core/protocol';
import type { FaultReason } from './html/frameLink';
import { FrameWorld } from './html/FrameWorld';
import { MapWorld } from './map/MapWorld';
import { ProceduralWorld } from './procedural';
import { StreetWorld } from './street/StreetWorld';
import { VideoWorld, type VideoWorldOptions } from './video/VideoWorld';
import type { World } from './World';

export { WORLDS, worldInfo, type World, type WorldInfo } from './World';

export interface PackWorldContext {
  pack: JourneyPack;
  /** Where this display loads the pack's files from. */
  base: string | undefined;
  onFault(reason: FaultReason, detail?: string): void;
  /** What the pack's world saved last time. */
  data?: unknown;
  onSave?(data: unknown): void;
}

/** Builds the world a display asked for. The procedural drive needs WebGL and may throw. */
export function createWorld(id: WorldId, prefs: ClientPrefs, onContextLost: () => void, packWorld?: PackWorldContext, video?: VideoWorldOptions): World {
  switch (id) {
    case 'map':
      return new MapWorld(prefs);
    case 'street':
      return new StreetWorld(prefs);
    case 'html':
      if (!packWorld) throw new Error('a pack world needs its pack');
      return new FrameWorld(prefs, packWorld);
    case 'video':
      if (!video) throw new Error('the video tour needs footage');
      return new VideoWorld(prefs, video);
    default:
      return new ProceduralWorld(prefs, onContextLost);
  }
}
