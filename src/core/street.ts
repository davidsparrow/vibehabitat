import { bearingDiff, distanceM, type LonLat, type Route } from './geo';

/**
 * Picks street-level photos along a road for the street photo drive. Pure, so
 * the choice can be tested without the network: give it the images Mapillary
 * returned for a stretch of road and the route, and it returns the frames to
 * show in driving order.
 */

/** The metadata VibeHabitat keeps from a Mapillary image. */
export interface StreetImage {
  id: string;
  /** [lon, lat], the processed position when there is one. */
  position: LonLat;
  /** Compass angle 0..360, the processed one when there is one. */
  heading?: number;
  capturedAt?: number;
  sequence?: string;
  pano?: boolean;
  /** Thumbnail URLs by width. */
  thumb256?: string;
  thumb1024?: string;
  thumb2048?: string;
}

export interface StreetFrame {
  id: string;
  /** Distance along the route where this photo was taken, metres. */
  along: number;
  url: string;
  sequence?: string;
  capturedAt?: number;
}

export interface PlanOptions {
  /** Keep photos within this many metres of the road. */
  maxOff?: number;
  /** Keep photos facing within this many degrees of the direction of travel. */
  maxHeadingDiff?: number;
  /** Drop a photo closer than this to the previous one kept, metres. */
  minSpacing?: number;
  /** Another good sequence fills a gap longer than this, metres. */
  gapFill?: number;
  /** A poor sequence (on foot, far off the road, underexposed) only fills a gap longer than this, metres. */
  poorFill?: number;
  /** How bright each sequence is, 0..255 (see `sequenceSamples`). Unknown sequences are not marked down. */
  brightness?: ReadonlyMap<string, number>;
  /** The sequence on screen as this stretch begins: staying with it saves a jump of light and lens. */
  follow?: string;
  /** Prefer the larger thumbnail. */
  large?: boolean;
}

/** Reads one entry of Mapillary's `images` response into a StreetImage; undefined when unusable. */
export function parseMapillaryImage(raw: unknown): StreetImage | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id : typeof r.id === 'number' ? String(r.id) : undefined;
  const geom = (r.computed_geometry ?? r.geometry) as { type?: string; coordinates?: unknown } | undefined;
  const c = geom?.coordinates;
  if (!id || !Array.isArray(c) || c.length < 2 || typeof c[0] !== 'number' || typeof c[1] !== 'number') return undefined;
  const heading = typeof r.computed_compass_angle === 'number' ? r.computed_compass_angle : typeof r.compass_angle === 'number' ? r.compass_angle : undefined;
  const url = (k: string) => (typeof r[k] === 'string' && /^https:\/\//.test(r[k] as string) ? (r[k] as string) : undefined);
  return {
    id,
    position: [c[0], c[1]],
    heading,
    capturedAt: typeof r.captured_at === 'number' ? r.captured_at : undefined,
    sequence: typeof r.sequence === 'string' ? r.sequence : undefined,
    pano: r.is_pano === true,
    thumb256: url('thumb_256_url'),
    thumb1024: url('thumb_1024_url'),
    thumb2048: url('thumb_2048_url'),
  };
}

/** How far one photo carries the drive before it reads as frozen, metres. */
const CARRY_M = 50;

interface Placed extends StreetImage {
  along: number;
  off: number;
  url: string;
}

interface Sequence {
  key: string;
  photos: Placed[];
  /** 0..1: how much this capture looks like a drive down this road. */
  weight: number;
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];
const sequenceKey = (img: StreetImage) => img.sequence ?? `single:${img.id}`;

/** The photos that are on the road and face the way we drive. */
function placeImages(route: Route, images: StreetImage[], lo: number, hi: number, opts: PlanOptions): Placed[] {
  const maxOff = opts.maxOff ?? 35;
  const maxHeading = opts.maxHeadingDiff ?? 55;
  const placed: Placed[] = [];
  for (const img of images) {
    if (img.pano) continue;
    const url = (opts.large ? img.thumb2048 : undefined) ?? img.thumb1024 ?? img.thumb2048;
    if (!url) continue;
    const p = route.project(img.position, maxOff);
    if (!p || p.along < lo || p.along > hi) continue;
    if (img.heading !== undefined && bearingDiff(img.heading, route.bearingAt(p.along, 30)) > maxHeading) continue;
    placed.push({ ...img, along: p.along, off: p.off, url });
  }
  return placed;
}

/**
 * How fast the camera was moving through a sequence, m/s, from its own timestamps: the upper
 * quartile, so a car that waited at lights still reads as a car. Undefined without enough photos.
 */
export function captureSpeed(images: StreetImage[]): number | undefined {
  const timed = images.filter((i) => i.capturedAt !== undefined).sort((a, b) => a.capturedAt! - b.capturedAt!);
  const speeds: number[] = [];
  for (let i = 1; i < timed.length; i++) {
    const dt = (timed[i].capturedAt! - timed[i - 1].capturedAt!) / 1000;
    if (dt >= 0.2 && dt <= 30) speeds.push(distanceM(timed[i - 1].position, timed[i].position) / dt);
  }
  if (speeds.length < 2) return undefined;
  return speeds.sort((a, b) => a - b)[Math.floor(speeds.length * 0.75)];
}

/** Metres of [lo, hi] that these photos (in driving order) carry. */
function carried(photos: Placed[], hi: number): number {
  let m = 0;
  for (let i = 0; i < photos.length; i++) m += Math.min(CARRY_M, (photos[i + 1]?.along ?? hi) - photos[i].along);
  return m;
}

function groupSequences(placed: Placed[], images: StreetImage[], opts: PlanOptions): Sequence[] {
  const all = new Map<string, StreetImage[]>();
  for (const i of images) {
    const k = sequenceKey(i);
    const list = all.get(k);
    if (list) list.push(i);
    else all.set(k, [i]);
  }
  const groups = new Map<string, Placed[]>();
  for (const p of placed) {
    const k = sequenceKey(p);
    const list = groups.get(k);
    if (list) list.push(p);
    else groups.set(k, [p]);
  }
  return [...groups].map(([key, photos]) => {
    photos.sort((a, b) => a.along - b.along);
    const speed = captureSpeed(all.get(key) ?? []);
    const off = median(photos.map((p) => p.off));
    const light = opts.brightness?.get(key);
    let weight = speed === undefined ? 0.7 : speed < 2.5 ? 0.15 : speed < 4.5 ? 0.5 : 1;
    weight *= off <= 10 ? 1 : off <= 20 ? 0.7 : 0.35;
    if (light !== undefined) weight *= Math.max(0.2, Math.min(1, (light / GOOD_LIGHT) ** 1.5));
    return { key, photos, weight };
  });
}

/** Mean brightness (0..255) of a photo's lower part, the road, from which a sequence counts as well exposed. */
const GOOD_LIGHT = 95;
/** Sequences weighted below this only fill long gaps. */
const GOOD_WEIGHT = 0.4;

/**
 * The sequences worth measuring for brightness before planning: the ones that could carry most of
 * this stretch, each with a few small thumbnails spread along it.
 */
export function sequenceSamples(route: Route, images: StreetImage[], from: number, to: number, opts: PlanOptions = {}, max = 8): Array<{ key: string; urls: string[] }> {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return groupSequences(placeImages(route, images, lo, hi, opts), images, opts)
    .map((s) => ({ s, score: s.weight * carried(s.photos, hi) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ s }) => {
      const at = [0.2, 0.5, 0.8].map((t) => s.photos[Math.floor(t * s.photos.length)]);
      return { key: s.key, urls: [...new Set(at.map((p) => p.thumb256).filter((u): u is string => !!u))] };
    })
    .filter((s) => s.urls.length > 0);
}

/**
 * Chooses the frames for a stretch of road, in driving order: on the road, facing the way we
 * drive, from as few captures as possible so light and lens stay consistent. The capture that
 * carries most of the stretch comes first, counting well-exposed ones driven on the road for more;
 * the next best fills each gap it leaves.
 */
export function planStreetFrames(route: Route, images: StreetImage[], from: number, to: number, opts: PlanOptions = {}): StreetFrame[] {
  const minSpacing = opts.minSpacing ?? 6;
  const gapFill = opts.gapFill ?? 120;
  const poorFill = Math.max(gapFill, opts.poorFill ?? 400);
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const sequences = groupSequences(placeImages(route, images, lo, hi, opts), images, opts);
  const good = sequences.filter((s) => s.weight >= GOOD_WEIGHT);
  const poor = sequences.filter((s) => s.weight < GOOD_WEIGHT);

  const chosen: Placed[] = [];
  /** Fills the gap a..b (either end may be a photo already chosen) with the best sequence, then the gaps that leaves. */
  const fill = (a: number, b: number, from: Sequence[], longerThan: number, first = false): void => {
    if (b - a <= longerThan) return;
    let best: Placed[] | undefined;
    let bestScore = 0;
    for (const s of from) {
      const inside = s.photos.filter((p) => (first ? p.along >= a && p.along <= b : p.along > a + minSpacing && p.along < b - minSpacing));
      if (!inside.length) continue;
      const score = carried(inside, b) * s.weight * (s.key === opts.follow ? 1.5 : 1) + (inside[0].capturedAt ?? 0) / 1e15;
      if (score > bestScore) {
        bestScore = score;
        best = inside;
      }
    }
    if (!best) return;
    const run: Placed[] = [];
    for (const p of best) if (!run.length || p.along - run[run.length - 1].along >= minSpacing) run.push(p);
    chosen.push(...run);
    const ends = [a, ...run.map((p) => p.along), b];
    for (let i = 1; i < ends.length; i++) fill(ends[i - 1], ends[i], from, longerThan);
  };
  fill(lo, hi, good, Math.min(gapFill, hi - lo - 1), true);
  chosen.sort((a, b) => a.along - b.along);
  const ends = [lo, ...chosen.map((p) => p.along), hi];
  const nothing = !chosen.length;
  for (let i = 1; i < ends.length; i++) fill(ends[i - 1], ends[i], poor, nothing ? Math.min(poorFill, hi - lo - 1) : poorFill, nothing);

  return chosen.sort((a, b) => a.along - b.along).map((c) => ({ id: c.id, along: c.along, url: c.url, sequence: c.sequence, capturedAt: c.capturedAt }));
}

/** Mapillary returns at most this many photos for one search, and does not say which ones it left out. */
export const SEARCH_LIMIT = 2000;

export type BoxSearch = (bbox: [number, number, number, number]) => Promise<StreetImage[]>;

/**
 * Finds the photos along a stretch of road. One search over a busy stretch hits the limit and
 * hides most of the road, so the stretch is searched in short pieces, a few at a time, and a piece
 * that comes back full is searched again in halves. `piece` is the length that last worked:
 * pass the returned one to the next stretch.
 */
export async function searchStretch(
  route: Route,
  from: number,
  to: number,
  search: BoxSearch,
  opts: { piece?: number; minPiece?: number; parallel?: number; limit?: number; pad?: number } = {},
): Promise<{ images: StreetImage[]; piece: number }> {
  const minPiece = opts.minPiece ?? 100;
  const limit = opts.limit ?? SEARCH_LIMIT;
  const start = Math.max(minPiece, Math.min(500, opts.piece ?? 250));
  let shortest = start;
  let fullest = 0;
  const count = Math.max(1, Math.ceil((to - from) / start));
  const queue: Array<[number, number]> = Array.from({ length: count }, (_, i) => [from + ((to - from) * i) / count, from + ((to - from) * (i + 1)) / count]);
  const found = new Map<string, StreetImage>();
  const search1 = async ([a, b]: [number, number]): Promise<void> => {
    let full = false;
    for (const box of splitBbox(route.bbox(a, b, opts.pad ?? 40))) {
      const images = await search(box);
      for (const img of images) found.set(img.id, img);
      fullest = Math.max(fullest, images.length);
      full ||= images.length >= limit;
    }
    const half = (b - a) / 2;
    if (!full || half < minPiece) return;
    shortest = Math.min(shortest, half);
    await Promise.all([search1([a, a + half]), search1([a + half, b])]);
  };
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await search1(next);
  };
  await Promise.all(Array.from({ length: opts.parallel ?? 4 }, worker));
  return { images: [...found.values()], piece: fullest < limit / 4 ? Math.min(500, start * 2) : shortest };
}

/** The Mapillary `images` search for a box, as a URL: flat photos only. Boxes over 0.009 deg² are split by the caller. */
export function mapillaryImagesUrl(bbox: [number, number, number, number], token: string, opts: { limit?: number; large?: boolean } = {}): string {
  const fields = ['id', 'computed_geometry', 'geometry', 'computed_compass_angle', 'compass_angle', 'captured_at', 'sequence', 'is_pano', 'thumb_256_url', 'thumb_1024_url', ...(opts.large ? ['thumb_2048_url'] : [])];
  const q = new URLSearchParams({ access_token: token, fields: fields.join(','), bbox: bbox.map((n) => n.toFixed(6)).join(','), is_pano: 'false', limit: String(opts.limit ?? SEARCH_LIMIT) });
  return `https://graph.mapillary.com/images?${q}`;
}

/** Splits a bounding box into pieces no larger than Mapillary's 0.01 deg² limit. */
export function splitBbox(bbox: [number, number, number, number], maxArea = 0.009): Array<[number, number, number, number]> {
  const [a, b, c, d] = bbox;
  const w = c - a;
  const hgt = d - b;
  if (w * hgt <= maxArea || w <= 0 || hgt <= 0) return [bbox];
  if (w >= hgt) {
    const m = a + w / 2;
    return [...splitBbox([a, b, m, d], maxArea), ...splitBbox([m, b, c, d], maxArea)];
  }
  const m = b + hgt / 2;
  return [...splitBbox([a, b, c, m], maxArea), ...splitBbox([a, m, c, d], maxArea)];
}
