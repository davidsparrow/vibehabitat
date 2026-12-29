import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_CRUISE_RATE, footageClips, mapFootage, nextCruise, parseFootage, videoProgress, videoScene } from '../src/core/footage';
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

describe('footage that belongs to a pack and builds up', () => {
  const factory = () => parseFootage(JSON.parse(readFileSync('packs/widget-factory/footage.json', 'utf8')));

  it('reads the Factory footage: its pack, its stages and its break', () => {
    const { manifest, errors } = factory();
    expect(errors).toEqual([]);
    expect(manifest).toMatchObject({ pack: 'widget-factory', cruiseRate: 1, break: 'c-break-seamless.mp4' });
    expect(footageClips(manifest!)).toHaveLength(6);
    expect(footageClips(mapFootage(manifest!, (n) => `x/${n}`)).every((n) => n.startsWith('x/'))).toBe(true);
  });

  it('refuses stages that do not match the clips or do not rise from 0', () => {
    const errorsFor = (cruiseFrom: unknown) => parseFootage({ cruise: ['a.mp4', 'b.mp4'], stop: 's.mp4', cruiseFrom }).errors;
    expect(errorsFor([0, 0.5])).toEqual([]);
    for (const bad of [[0], [0.1, 0.5], [0, 0], [0, 1], [0, '0.5'], 'x']) expect(errorsFor(bad)).toHaveLength(1);
    expect(parseFootage({ cruise: ['a.mp4'], stop: 's.mp4', break: '../b.mp4' }).manifest).toBeUndefined();
    expect(parseFootage({ cruise: ['a.mp4'], stop: 's.mp4', pack: 3 }).manifest).toBeUndefined();
  });

  it('loops the clip for the progress so far; without stages the clips take turns', () => {
    const m = factory().manifest!;
    expect([0, 0.05, 0.08, 0.5, 0.7, 1].map((p) => nextCruise(m, 0, p))).toEqual([0, 0, 1, 1, 2, 2]);
    const turns = { cruise: ['a.mp4', 'b.mp4'], stop: 's.mp4', cruiseRate: 1 };
    expect([nextCruise(turns, 0, 0.9), nextCruise(turns, 1, 0)]).toEqual([1, 0]);
  });

  it('counts the final approach as all the way', () => {
    const snap = (phase: string, progress: number) => ({ journey: { phase, progress } }) as unknown as TourSnapshot;
    expect(videoProgress(undefined)).toBe(0);
    expect(videoProgress(snap('cruising', 0.4))).toBe(0.4);
    expect(videoProgress(snap('final-approach', 0.3))).toBe(1);
  });

  it('takes the break when nobody is working, and the stop when somebody needs you', () => {
    const at = (stopReason: string, journey: object = { phase: 'cruising' }, yourTurnAgent?: string) => ({ journey, motion: { stopped: true, stopReason }, activity: { yourTurnAgent } }) as unknown as TourSnapshot;
    expect(['idle', 'refuel', 'waiting', 'blocked', 'your-turn'].map((r) => videoScene(at(r), true))).toEqual(['break', 'break', 'stop', 'stop', 'stop']);
    expect(videoScene(at('idle'))).toBe('stop');
    expect(videoScene(at('idle', { phase: 'cruising' }, 'Claude'), true)).toBe('stop'); // Claude finished long ago: still your move
    expect(videoScene(at('', { phase: 'parked' }), true)).toBe('break');
    expect(videoScene(at('', { phase: 'parked', arrivedAt: 5 }), true)).toBe('arrive');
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
