import type { TourSnapshot } from './protocol';

/**
 * Footage for the video tour: clips with the cockpit already composited in, played instead of the drawn world
 * (the "baked clips" stage of the release plan, 16 Oct 2026). A folder holds the clips and a `footage.json` naming
 * them. Read by the host, which hands the display playable URLs in place of the file names.
 *
 * The car on video has two speeds, cruise and stopped (25 Nov 2026): playing footage slower than it was made reads
 * as slow motion, so the app's slower behaviours (thinking, reviewing, tests running, idle) keep cruising on video
 * and the dashboard shows them. A journey is far longer than the footage, so the cruise stretches repeat in road order.
 */
export interface FootageManifest {
  /** The one pack this footage belongs to, shown in place of that pack's own world. Without it, every road pack plays it. */
  pack?: string;
  /** Cruise stretches in road order, repeated while the car drives. */
  cruise: string[];
  /**
   * The journey progress (0 to 1) each cruise clip takes over at, for footage that shows the work building up: the clip
   * for the progress so far loops, and the next one waits until the journey gets there. Without it the clips take turns.
   */
  cruiseFrom?: number[];
  /** Plays, looping, while the car is stopped. */
  stop: string;
  /** Plays, looping, while nobody is working and it is not your move: a stop for idleness or a refuel, and a journey parked on the way. */
  break?: string;
  /** Plays, looping, once the car has arrived or parked; the stop clip if absent. */
  arrival?: string;
  /** Playback rate while cruising. V2 plates play 15% faster than they are generated (25 Nov 2026). */
  cruiseRate: number;
}

export const DEFAULT_CRUISE_RATE = 1.15;

const isClip = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && !v.includes('..') && /\.(mp4|webm|mov)$/i.test(v);

const isStages = (v: unknown, clips: number): v is number[] =>
  Array.isArray(v) && v.length === clips && v[0] === 0 && v.every((n, i) => typeof n === 'number' && n < 1 && (i === 0 || n > v[i - 1]));

/** Checks a parsed `footage.json`; clip names must be plain files in the footage folder. */
export function parseFootage(raw: unknown): { manifest?: FootageManifest; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return { errors: ['footage.json must be an object'] };
  const r = raw as Record<string, unknown>;
  const cruise = Array.isArray(r.cruise) ? r.cruise : [];
  if (!cruise.length) errors.push('cruise must list at least one clip');
  if (cruise.some((c) => !isClip(c))) errors.push('cruise clips must be .mp4, .webm or .mov files in the footage folder');
  if (!isClip(r.stop)) errors.push('stop must be a clip in the footage folder');
  if (r.arrival !== undefined && !isClip(r.arrival)) errors.push('arrival must be a clip in the footage folder');
  if (r.break !== undefined && !isClip(r.break)) errors.push('break must be a clip in the footage folder');
  if (r.pack !== undefined && (typeof r.pack !== 'string' || !r.pack)) errors.push('pack must be the id of a pack');
  if (r.cruiseFrom !== undefined && !isStages(r.cruiseFrom, cruise.length)) errors.push('cruiseFrom must give each cruise clip its starting progress, rising from 0 and below 1');
  const rate = r.cruiseRate === undefined ? DEFAULT_CRUISE_RATE : r.cruiseRate;
  if (typeof rate !== 'number' || !(rate >= 0.5 && rate <= 2)) errors.push('cruiseRate must be a number from 0.5 to 2');
  if (errors.length) return { errors };
  return {
    manifest: {
      ...(r.pack ? { pack: r.pack as string } : {}),
      cruise: cruise as string[],
      ...(r.cruiseFrom ? { cruiseFrom: r.cruiseFrom as number[] } : {}),
      stop: r.stop as string,
      ...(r.break ? { break: r.break as string } : {}),
      ...(r.arrival ? { arrival: r.arrival as string } : {}),
      cruiseRate: rate as number,
    },
    errors,
  };
}

/** Every clip a manifest names, once each. */
export function footageClips(m: FootageManifest): string[] {
  return [...new Set([...m.cruise, m.stop, ...(m.break ? [m.break] : []), ...(m.arrival ? [m.arrival] : [])])];
}

/** The manifest with every clip name replaced, say by a URL the display can play. */
export function mapFootage(m: FootageManifest, clip: (name: string) => string): FootageManifest {
  return { ...m, cruise: m.cruise.map(clip), stop: clip(m.stop), ...(m.break ? { break: clip(m.break) } : {}), ...(m.arrival ? { arrival: clip(m.arrival) } : {}) };
}

/** Which cruise clip follows `item`: the one for the progress so far, or the next in turn when the footage has no stages. */
export function nextCruise(m: FootageManifest, item: number, progress: number): number {
  if (!m.cruiseFrom) return (item + 1) % m.cruise.length;
  return Math.max(0, m.cruiseFrom.filter((from) => from <= progress).length - 1);
}

/** How far along the video should look: the journey's progress, and all the way once it is on its final approach. */
export function videoProgress(snap: TourSnapshot | undefined): number {
  const j = snap?.journey;
  return !j ? 0 : j.phase === 'final-approach' ? 1 : j.progress;
}

export type VideoScene = 'drive' | 'stop' | 'break' | 'arrive';

/**
 * What the video shows for a snapshot: the drive, a stop, or the arrival. No journey yet is a stop. Footage with a
 * break clip keeps its stop for when it is your move (an agent asks, or has finished its turn, however long ago), and
 * takes the break when simply nobody is working.
 */
export function videoScene(snap: TourSnapshot | undefined, hasBreak = false): VideoScene {
  const j = snap?.journey;
  if (!snap || !j) return 'stop';
  if (hasBreak && j.phase === 'parked' && !j.arrivedAt) return 'break';
  if (j.phase === 'arrived' || j.phase === 'staying' || j.phase === 'parked') return 'arrive';
  if (!snap.motion.stopped) return 'drive';
  const { stopReason } = snap.motion;
  const onBreak = stopReason === 'refuel' || (stopReason === 'idle' && !snap.activity.yourTurnAgent);
  return hasBreak && onBreak ? 'break' : 'stop';
}
