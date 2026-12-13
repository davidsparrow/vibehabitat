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
  /** Cruise stretches in road order, repeated while the car drives. */
  cruise: string[];
  /** Plays, looping, while the car is stopped. */
  stop: string;
  /** Plays, looping, once the car has arrived or parked; the stop clip if absent. */
  arrival?: string;
  /** Playback rate while cruising. V2 plates play 15% faster than they are generated (25 Nov 2026). */
  cruiseRate: number;
}

export const DEFAULT_CRUISE_RATE = 1.15;

const isClip = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && !v.includes('..') && /\.(mp4|webm|mov)$/i.test(v);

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
  const rate = r.cruiseRate === undefined ? DEFAULT_CRUISE_RATE : r.cruiseRate;
  if (typeof rate !== 'number' || !(rate >= 0.5 && rate <= 2)) errors.push('cruiseRate must be a number from 0.5 to 2');
  if (errors.length) return { errors };
  return {
    manifest: { cruise: cruise as string[], stop: r.stop as string, ...(r.arrival ? { arrival: r.arrival as string } : {}), cruiseRate: rate as number },
    errors,
  };
}

/** Every clip a manifest names, once each. */
export function footageClips(m: FootageManifest): string[] {
  return [...new Set([...m.cruise, m.stop, ...(m.arrival ? [m.arrival] : [])])];
}

export type VideoScene = 'drive' | 'stop' | 'arrive';

/** What the video shows for a snapshot: the drive, a stop, or the arrival. No journey yet is a stop. */
export function videoScene(snap: TourSnapshot | undefined): VideoScene {
  const j = snap?.journey;
  if (!snap || !j) return 'stop';
  if (j.phase === 'arrived' || j.phase === 'staying' || j.phase === 'parked') return 'arrive';
  return snap.motion.stopped ? 'stop' : 'drive';
}
