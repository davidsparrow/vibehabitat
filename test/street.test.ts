import { describe, expect, it } from 'vitest';
import { Route } from '../src/core/geo';
import { captureSpeed, mapillaryImagesUrl, parseMapillaryImage, planStreetFrames, searchStretch, sequenceSamples, splitBbox, type StreetImage } from '../src/core/street';

// A straight road north, about 1.1 km.
const route = new Route([
  [0, 0],
  [0, 0.01],
]);

function img(id: string, lat: number, extra: Partial<StreetImage> = {}): StreetImage {
  return { id, position: [0, lat], heading: 0, sequence: 'A', thumb1024: `https://x/${id}.jpg`, ...extra };
}

describe('street photo planning', () => {
  it('reads a Mapillary image, preferring processed position and angle', () => {
    const parsed = parseMapillaryImage({
      id: '123',
      geometry: { type: 'Point', coordinates: [1, 1] },
      computed_geometry: { type: 'Point', coordinates: [2, 2] },
      compass_angle: 10,
      computed_compass_angle: 20,
      captured_at: 5,
      sequence: 's',
      is_pano: false,
      thumb_1024_url: 'https://cdn/x.jpg',
      thumb_2048_url: 'http://insecure/x.jpg',
    });
    expect(parsed).toMatchObject({ id: '123', position: [2, 2], heading: 20, capturedAt: 5, sequence: 's', pano: false, thumb1024: 'https://cdn/x.jpg' });
    expect(parsed?.thumb2048).toBeUndefined();
    expect(parseMapillaryImage({ id: 'x' })).toBeUndefined();
    expect(parseMapillaryImage(null)).toBeUndefined();
  });

  it('keeps photos on the road, facing forward, in driving order', () => {
    const frames = planStreetFrames(
      route,
      [
        img('c', 0.006),
        img('a', 0.001),
        img('b', 0.003),
        img('off', 0.004, { position: [0.002, 0.004] }), // 200 m off the road
        img('back', 0.005, { heading: 180 }), // facing the other way
        img('pano', 0.007, { pano: true }),
        img('nourl', 0.008, { thumb1024: undefined }),
      ],
      0,
      route.length,
    );
    expect(frames.map((f) => f.id)).toEqual(['a', 'b', 'c']);
    expect(frames[0].along).toBeLessThan(frames[1].along);
  });

  it('prefers one sequence and fills long gaps from others', () => {
    const frames = planStreetFrames(
      route,
      [img('a1', 0.001), img('a2', 0.0015), img('a3', 0.008, { sequence: 'A' }), img('b1', 0.004, { sequence: 'B' }), img('b2', 0.0012, { sequence: 'B' })],
      0,
      route.length,
      { gapFill: 100 },
    );
    const ids = frames.map((f) => f.id);
    expect(ids).toContain('b1'); // fills the 700 m gap between a2 and a3
    expect(ids).not.toContain('b2'); // too close to a1/a2, and A is the dominant sequence
    expect(ids).toEqual([...ids].sort((x, y) => frames.find((f) => f.id === x)!.along - frames.find((f) => f.id === y)!.along));
  });

  it('drops photos closer than the spacing and ignores those outside the stretch', () => {
    const frames = planStreetFrames(route, [img('a', 0.001), img('a-dup', 0.001001), img('far', 0.0095)], 0, 500, { minSpacing: 6 });
    expect(frames.map((f) => f.id)).toEqual(['a']);
  });

  /** A capture every `step` metres along the road between two distances, at a speed in m/s. */
  function capture(sequence: string, from: number, to: number, speed: number, extra: Partial<StreetImage> = {}, step = 10): StreetImage[] {
    const out: StreetImage[] = [];
    for (let d = from; d <= to; d += step) {
      const lat = d / 111_195;
      out.push(img(`${sequence}${d}`, lat, { sequence, capturedAt: 1e12 + ((d - from) / speed) * 1000, thumb256: `https://x/s/${sequence}${d}.jpg`, ...extra }));
    }
    return out;
  }
  const used = (images: StreetImage[], opts = {}) => new Set(planStreetFrames(route, images, 0, 1000, opts).map((f) => f.sequence));

  it('tells a drive from a walk by its timestamps', () => {
    expect(captureSpeed(capture('car', 0, 500, 15))).toBeCloseTo(15, 0);
    expect(captureSpeed(capture('walk', 0, 500, 1.3))).toBeCloseTo(1.3, 1);
    expect(captureSpeed([img('one', 0.001)])).toBeUndefined();
  });

  it('prefers a drive to a longer walk, and walks only where a drive leaves a long gap', () => {
    const drive = capture('car', 0, 500, 15);
    expect(used([...drive, ...capture('walk', 0, 1000, 1.3)], { poorFill: 600 })).toEqual(new Set(['car']));
    const frames = planStreetFrames(route, [...drive, ...capture('walk', 0, 1000, 1.3)], 0, 1000, { poorFill: 300 });
    expect(frames.find((f) => f.sequence === 'walk')!.along).toBeGreaterThan(500);
    // With nothing else on the road, a walk is better than nothing.
    expect(used(capture('walk', 0, 300, 1.3))).toEqual(new Set(['walk']));
  });

  it('prefers a well-exposed drive to a dark one, and otherwise stays with the one on screen', () => {
    const both = [...capture('dark', 0, 1000, 15), ...capture('light', 0, 900, 15)];
    expect(used(both, { brightness: new Map([['dark', 20], ['light', 110]]) })).toEqual(new Set(['light']));
    expect(used(both, { follow: 'light' })).toEqual(new Set(['light']));
    expect(used(both)).toEqual(new Set(['dark']));
  });

  it('samples the sequences worth measuring, spread along the stretch', () => {
    const samples = sequenceSamples(route, [...capture('a', 0, 1000, 15), ...capture('b', 0, 200, 15)], 0, 1000, {}, 1);
    expect(samples).toHaveLength(1);
    expect(samples[0].key).toBe('a');
    expect(samples[0].urls).toHaveLength(3);
  });

  it('searches in pieces, and again in halves where a piece comes back full', async () => {
    const all = capture('a', 0, 1000, 15, {}, 1);
    const boxes: number[] = [];
    const search = async ([, lo, , hi]: [number, number, number, number]) => {
      const hits = all.filter((i) => i.position[1] >= lo && i.position[1] <= hi);
      boxes.push(hits.length);
      return hits.slice(0, 250);
    };
    const { images, piece } = await searchStretch(route, 0, 1000, search, { limit: 250, pad: 5, minPiece: 50, piece: 500 });
    expect(new Set(images.map((i) => i.id)).size).toBe(all.length); // nothing lost to the limit
    expect(boxes).toHaveLength(2 + 4 + 8);
    expect(piece).toBe(125);
    // An empty road needs few searches, and lets the next stretch use longer pieces.
    const empty = await searchStretch(route, 0, 1000, async () => [], {});
    expect(empty).toEqual({ images: [], piece: 500 });
    await expect(searchStretch(route, 0, 1000, async () => Promise.reject(new Error('down')))).rejects.toThrow('down');
  });

  it('builds the search URL and splits big boxes', () => {
    const url = mapillaryImagesUrl([-121.95, 36.4, -121.9, 36.45], 'MLY|token');
    expect(url.startsWith('https://graph.mapillary.com/images?')).toBe(true);
    expect(url).toContain('access_token=MLY%7Ctoken');
    expect(url).toContain('bbox=-121.950000%2C36.400000%2C-121.900000%2C36.450000');
    expect(url).toContain('thumb_1024_url');
    expect(url).toContain('is_pano=false');
    expect(url).not.toContain('thumb_2048_url');
    expect(mapillaryImagesUrl([0, 0, 1, 1], 't', { large: true })).toContain('thumb_2048_url');
    expect(splitBbox([0, 0, 0.05, 0.05])).toHaveLength(1);
    const parts = splitBbox([0, 0, 0.2, 0.1]);
    expect(parts.length).toBeGreaterThanOrEqual(3);
    for (const [a, b, c, d] of parts) expect((c - a) * (d - b)).toBeLessThanOrEqual(0.009 + 1e-9);
  });
});
