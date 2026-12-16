import { describe, expect, it } from 'vitest';
import { fileRef } from '../src/core/events';
import { DEFAULT_PREFS, WORLD_DATA_MAX_BYTES } from '../src/core/protocol';
import { AgentTags, isWorldToHost, toWorldPrefs, toWorldRenderState, toWorldSnapshot, WORLD_PROTOCOL } from '../src/core/worldProtocol';
import { BUILTIN_PACKS } from '../src/packs';
import { makeSession } from './helpers';

const SECRET = 'SUPER-SECRET-PATH';

describe('world protocol', () => {
  it('redacts everything about the project from the snapshot a pack world receives', () => {
    const { session, emit, type } = makeSession();
    session.startJourney('california-coast', 'day-trip');
    emit({ type: 'editor.focus', file: fileRef(`src/${SECRET}.ts`, 'TypeScript') });
    type(`src/${SECRET}.ts`);
    emit({ type: 'git', branch: `feature/${SECRET}`, repo: SECRET, changes: 2, staged: 0, ahead: 0, behind: 0, files: [`${SECRET}.ts`] });
    emit({ type: 'diagnostics', errors: 1, warnings: 2, top: [{ file: fileRef(`${SECRET}.ts`, 'TypeScript'), line: 1, severity: 'error', message: `${SECRET} is wrong` }] });
    // Agents with the secret in their ids, names, words and tools: a world gets only tags, jobs and kinds.
    emit({ type: 'agent', agentId: `claude:${SECRET}`, name: `${SECRET} bot`, role: 'copilot', status: 'waiting', ask: 'approval', tool: `${SECRET}Tool`, detail: `Needs ${SECRET}` });
    emit({ type: 'agent', agentId: `claude:${SECRET}:sub:1`, name: 'QA', role: 'qa', status: 'working', detail: `${SECRET} tests`, parentId: `claude:${SECRET}` });
    emit({ type: 'agent.tool', agentId: `claude:${SECRET}:sub:1`, tool: 'edit', phase: 'start' });
    emit({ type: 'agent.pulse', agentId: `claude:${SECRET}` });
    const snap = session.tick();
    const serialized = JSON.stringify(snap);
    expect(serialized).toContain(SECRET);

    const world = toWorldSnapshot(snap);
    const out = JSON.stringify(world);
    expect(out).not.toContain(SECRET);
    expect(out).not.toContain('atlas');
    expect(world.diagnostics).toEqual({ errors: 1, warnings: 2 });
    expect(world.journey?.progress).toBe(snap.journey?.progress);
    expect(world.motion.behavior).toBe(snap.motion.behavior);
    expect(world.activity.state).toBe(snap.activity.state);
    expect(world.moments).toEqual(snap.moments);
    expect(Object.keys(world).sort()).toEqual(['activity', 'agents', 'alerts', 'at', 'beats', 'crew', 'diagnostics', 'journey', 'moments', 'motion', 'results']);
    const [lead, qa] = world.crew;
    expect(lead).toMatchObject({ tag: expect.stringMatching(/^a\d+$/), role: 'copilot', status: 'waiting', ask: 'approval' });
    expect(lead).not.toHaveProperty('parent');
    expect(qa).toMatchObject({ parent: lead.tag, role: 'qa', status: 'working', tool: 'edit' });
    expect(world.beats.map((b) => [b.kind, b.agent, b.tool])).toEqual([
      ['tool', qa.tag, 'edit'],
      ['talk', lead.tag, undefined],
    ]);
  });

  it('tags each agent the same way in every snapshot, and its beats with its tag', () => {
    const tags = new AgentTags();
    const { session, emit, clock } = makeSession();
    emit({ type: 'agent', agentId: 'one', name: 'Claude', role: 'copilot', status: 'working' });
    const first = toWorldSnapshot(session.tick(), tags);
    emit({ type: 'agent', agentId: 'two', name: 'Codex', role: 'copilot', status: 'working' });
    emit({ type: 'agent.tool', agentId: 'one', tool: 'run', phase: 'start' });
    clock.advance(250);
    const second = toWorldSnapshot(session.tick(), tags);
    expect(first.crew.map((a) => a.tag)).toEqual(['a1']);
    expect(second.crew.map((a) => a.tag)).toEqual(['a1', 'a2']);
    expect(second.beats).toEqual([expect.objectContaining({ agent: 'a1', kind: 'tool', tool: 'run' })]);
    // A tag never goes to another agent, even once the first has left and been forgotten.
    emit({ type: 'agent.remove', agentId: 'one' });
    tags.prune(new Set(['two']), 0);
    emit({ type: 'agent', agentId: 'three', name: 'Aider', role: 'copilot', status: 'working' });
    clock.advance(5_000);
    expect(toWorldSnapshot(session.tick(), tags).crew.map((a) => a.tag)).toEqual(['a2', 'a3']);
  });

  it('keeps the display keys and radio out of the prefs a world sees', () => {
    const prefs = { ...DEFAULT_PREFS, worldKeys: { mapillary: 'MLY-SECRET', maptiler: 'MT-SECRET' } };
    const out = toWorldPrefs(prefs);
    expect(JSON.stringify(out)).not.toContain('SECRET');
    expect(out).toEqual({ reducedMotion: false, staticScenery: false, noCameraMotion: false, noWeather: false, highContrast: false, fps: 60, lowGpu: false });
  });

  it('sends the render state without the pack object', () => {
    const pack = BUILTIN_PACKS[0];
    const st = toWorldRenderState({ pack, worldKey: 'k', seed: 1, timeOfDay: 'day', weather: 'clear', progress: 0.5, sceneKey: 's', env: pack.environment, behavior: 'cruise', targetSpeed: 1 });
    expect('pack' in st).toBe(false);
    expect(st.packId).toBe(pack.id);
    expect(st.cruiseSpeed).toBe(pack.cruiseSpeed);
  });

  it('accepts only well-formed world messages', () => {
    expect(isWorldToHost({ vt: 'world', t: 'ready', v: WORLD_PROTOCOL })).toBe(true);
    expect(isWorldToHost({ vt: 'world', t: 'stats', stats: { fps: 60, pixelRatio: 2, speed: 12 } })).toBe(true);
    expect(isWorldToHost({ vt: 'world', t: 'stats', stats: { fps: 'fast' } })).toBe(false);
    expect(isWorldToHost({ vt: 'world', t: 'asset', id: 1, path: 'a.png' })).toBe(true);
    expect(isWorldToHost({ vt: 'host', t: 'ready', v: 1 })).toBe(false);
    expect(isWorldToHost({ type: 'toast', text: 'hi' })).toBe(false);
    expect(isWorldToHost(null)).toBe(false);
  });

  it('takes a save only as plain JSON that fits, or null to forget', () => {
    expect(isWorldToHost({ vt: 'world', t: 'save', data: { jars: [{ theme: 'orchard' }] } })).toBe(true);
    expect(isWorldToHost({ vt: 'world', t: 'save', data: null })).toBe(true);
    expect(isWorldToHost({ vt: 'world', t: 'save' })).toBe(false);
    expect(isWorldToHost({ vt: 'world', t: 'save', data: 'x'.repeat(WORLD_DATA_MAX_BYTES) })).toBe(false);
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(isWorldToHost({ vt: 'world', t: 'save', data: loop })).toBe(false);
    expect(isWorldToHost({ vt: 'world', t: 'save', data: 10n })).toBe(false);
  });
});
