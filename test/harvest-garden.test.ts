// The 3D garden's promise: nothing in it moves in step with anything else. These run its simulation
// (no drawing) and measure that, so it cannot quietly fall back into a chorus.
import { readFileSync } from 'node:fs';
import { MeshStandardMaterial, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';

const src = '../packs/harvest-garden/3d/src';
const load = (file: string): Promise<any> => import(/* @vite-ignore */ `${src}/${file}.js`);
const FRAME = 1 / 60;

let nodes: Record<string, Object3D>;
let life: any, plants: any, Beds: any, Tree: any, Gardeners: any, leafMats: any;

beforeAll(async () => {
  const file = readFileSync(new URL('../packs/harvest-garden/world/garden.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  nodes = Object.fromEntries(gltf.scene.children.map((o) => [o.name, o]));
  [life, plants] = await Promise.all([load('life'), load('plants')]);
  ({ Beds } = await load('beds'));
  ({ Tree } = await load('tree'));
  ({ Gardeners } = await load('gardeners'));
  leafMats = (await load('foliage')).foliageMaterials();
});

const mats = () => new Proxy({ glow: new MeshStandardMaterial() } as Record<string, MeshStandardMaterial>, { get: (o, k: string) => (o[k] ??= new MeshStandardMaterial()) });
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
/** 1: the two move as one. 0: nothing to do with each other. */
function together(a: number[], b: number[]): number {
  const ma = mean(a), mb = mean(b);
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 1;
}
const pairs = <T>(list: T[]) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b] as const));
const spread = (x: number[]) => Math.max(...x) - Math.min(...x);

function meadow(theme = 'vegetables') {
  const wind = new life.Wind(), beds = new Beds(leafMats), tree = new Tree(nodes, mats(), leafMats);
  beds.set(plants.THEMES[theme], 7);
  tree.dress(plants.THEMES[theme]);
  let clock = 0;
  const step = (stir: boolean, progress = 0.9, call = 0) => {
    clock += FRAME;
    wind.update(FRAME, stir ? 0.9 : 0);
    beds.update(FRAME, progress, stir, wind, []);
    tree.update(FRAME, progress, stir, wind, call, clock, 0);
  };
  return { beds, tree, step };
}

describe('nothing in the 3D garden moves in step', () => {
  it('plants side by side in one bed each swing in their own way', () => {
    const { beds, step } = meadow();
    for (let i = 0; i < 300; i++) step(true);
    const swings = new Map<any, number[]>(beds.plants.map((o: any) => [o, []]));
    for (let i = 0; i < 1800; i++) { step(true); for (const [o, log] of swings) log.push(o.stem.vx); }
    for (let bed = 0; bed < 6; bed++) {
      const alike = pairs(beds.plants.filter((o: any) => o.bed === bed)).map(([a, b]) => together(swings.get(a)!, swings.get(b)!));
      expect(mean(alike), `bed ${bed}`).toBeLessThan(0.5);
      expect(Math.max(...alike), `bed ${bed}`).toBeLessThan(0.92);
    }
  });

  it('nor do boughs, or the lanterns and fruit that hang from one bough', () => {
    const { tree, step } = meadow();
    for (let i = 0; i < 300; i++) step(true);
    for (const things of [tree.boughs.slice(0, 18), tree.lamps, tree.fruit]) {
      const logs = things.map(() => [] as number[]);
      for (let i = 0; i < 1800; i++) { step(true); things.forEach((o: any, n: number) => logs[n].push(o.stem.vx)); }
      const alike = pairs(logs).map(([a, b]) => together(a as number[], b as number[]));
      expect(Math.abs(mean(alike))).toBeLessThan(0.2);
      expect(Math.max(...alike)).toBeLessThan(0.95);
    }
  });

  it('at a stop each comes to rest in its own time, and all are still within five seconds', () => {
    const { beds, tree, step } = meadow();
    for (let i = 0; i < 600; i++) step(true);
    for (const things of [beds.plants, tree.boughs.slice(0, 18), tree.lamps]) {
      const rest = new Map<any, number>(things.map((o: any) => [o, 0]));
      for (let i = 0; i < 480; i++) { step(false); for (const o of things) if (Math.abs(o.stem.vx) + Math.abs(o.stem.vz) > 0.01) rest.set(o, i * FRAME); }
      expect(Math.max(...rest.values())).toBeLessThan(5);
      for (let i = 0; i < 300; i++) step(true);
    }
    const { beds: b, step: go } = meadow();
    for (let i = 0; i < 600; i++) go(true);
    const rest = new Map<any, number>();
    for (let i = 0; i < 480; i++) { go(false); for (const o of b.plants) if (Math.abs(o.stem.vx) > 0.01) rest.set(o, i * FRAME); }
    expect(spread([...rest.values()])).toBeGreaterThan(1);
  });

  it('six gardeners given the same job at the same instant start, work and stand apart', () => {
    const g = new Gardeners(nodes, mats());
    const crew = ['a', 'b', 'c', 'd', 'e', 'f'].map((tag, i) => ({ tag, parent: i ? 'a' : undefined, role: 'eng', status: 'working' }));
    g.meet(crew);
    const w = { stir: true, bed: 3, gate: 0, raining: () => 0, cheering: 0, messenger() {}, dig() {}, toss() {}, weed() {}, brush() {}, pour() {} };
    for (let i = 0; i < 600; i++) g.update(FRAME, w);
    for (const { tag } of crew) g.hear({ type: 'tool', tag, tool: 'edit' });
    const began = new Map<string, number>(), hands = crew.map(() => [] as number[]);
    for (let i = 0; i < 1200; i++) {
      g.update(FRAME, w);
      g.list.forEach((o: any, n: number) => { if (o.act && !began.has(o.tag)) began.set(o.tag, i); hands[n].push(o.handAt.y); });
    }
    expect(new Set(began.values()).size).toBe(6);
    expect(spread([...began.values()]) * FRAME).toBeGreaterThan(0.4);
    expect(mean(pairs(hands).map(([a, b]) => together(a, b)))).toBeLessThan(0.5);
    // Each looks like nobody else, and one apron says they are one crew.
    expect(new Set(g.list.map((o: any) => o.colors.tint_shirt)).size).toBe(6);
    expect(new Set(g.list.map((o: any) => o.colors.tint_apron)).size).toBe(1);
    for (const [a, b] of pairs<any>(g.list)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.3);
  });
});
