import { describe, expect, it } from 'vitest';
import { DEFAULT_CRUISE_RATE, footageClips, parseFootage, videoScene } from '../src/core/footage';
import type { TourSnapshot } from '../src/core/protocol';

describe('footage.json', () => {
  it('reads a manifest, the cruise rate defaulting to 15% faster', () => {
    const { manifest, errors } = parseFootage({ cruise: ['coast.mp4', 'cliff.mp4'], stop: 'overlook-hold.mp4' });
    expect(errors).toEqual([]);
    expect(manifest).toEqual({ cruise: ['coast.mp4', 'cliff.mp4'], stop: 'overlook-hold.mp4', cruiseRate: DEFAULT_CRUISE_RATE });
    expect(DEFAULT_CRUISE_RATE).toBe(1.15);
    expect(parseFootage({ cruise: ['a.mp4'], stop: 'b.webm', arrival: 'c.mov', cruiseRate: 1 }).manifest).toEqual({ cruise: ['a.mp4'], stop: 'b.webm', arrival: 'c.mov', cruiseRate: 1 });
  });

  it('refuses clips outside the folder, other files and odd rates', () => {
    expect(parseFootage(null).errors).toHaveLength(1);
    expect(parseFootage({ cruise: [], stop: 'b.mp4' }).errors).toContain('cruise must list at least one clip');
    expect(parseFootage({ cruise: ['../../secret.mp4'], stop: 'b.mp4' }).manifest).toBeUndefined();
    expect(parseFootage({ cruise: ['a.mp4'], stop: 'notes.txt' }).manifest).toBeUndefined();
    expect(parseFootage({ cruise: ['a.mp4'], stop: 'b.mp4', arrival: 7 }).manifest).toBeUndefined();
    expect(parseFootage({ cruise: ['a.mp4'], stop: 'b.mp4', cruiseRate: 4 }).manifest).toBeUndefined();
    expect(parseFootage({ cruise: ['a.mp4'], stop: 'b.mp4', cruiseRate: '1.15' }).manifest).toBeUndefined();
  });

  it('lists each clip once', () => {
    expect(footageClips({ cruise: ['a.mp4', 'b.mp4', 'a.mp4'], stop: 'h.mp4', arrival: 'h.mp4', cruiseRate: 1.15 })).toEqual(['a.mp4', 'b.mp4', 'h.mp4']);
  });
});

describe('what the video shows', () => {
  const snap = (phase: string | null, stopped: boolean) =>
    ({ journey: phase ? { phase } : null, motion: { stopped } }) as unknown as TourSnapshot;

  it('drives while the car moves, whatever its speed in the drawn world', () => {
    expect(videoScene(snap('cruising', false))).toBe('drive');
    expect(videoScene(snap('departing', false))).toBe('drive');
    expect(videoScene(snap('final-approach', false))).toBe('drive');
  });

  it('stops when the car stops, and before any journey', () => {
    expect(videoScene(snap('cruising', true))).toBe('stop');
    expect(videoScene(snap(null, false))).toBe('stop');
    expect(videoScene(undefined)).toBe('stop');
  });

  it('shows the arrival once arrived or parked', () => {
    expect(videoScene(snap('arrived', true))).toBe('arrive');
    expect(videoScene(snap('staying', true))).toBe('arrive');
    expect(videoScene(snap('parked', true))).toBe('arrive');
  });
});
