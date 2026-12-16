import { describe, expect, it } from 'vitest';
import { CrewEvents, STORE_MAX_BYTES, type WorldEvent } from '../sdk/world/src/vibehabitat-world';
import { isClientCommand, WORLD_DATA_MAX_BYTES } from '../src/core/protocol';
import { KEYS, MemoryStore } from '../src/core/session';
import { AgentTags, toWorldSnapshot, type WorldSnapshot } from '../src/core/worldProtocol';
import { makeSession } from './helpers';

const GARDEN = 'harvest-garden';

describe('agent beats', () => {
  it('numbers each tool call and talk, keeps them a few seconds, and shows the call in flight', () => {
    const { session, emit, clock } = makeSession();
    emit({ type: 'agent', agentId: 'c', name: 'Claude', role: 'copilot', status: 'tool' });
    emit({ type: 'agent.tool', agentId: 'c', tool: 'edit', phase: 'start' });
    emit({ type: 'agent.tool', agentId: 'c', tool: 'run', phase: 'start' });
    let snap = session.tick();
    expect(snap.beats.map((b) => [b.seq, b.kind, b.tool])).toEqual([
      [1, 'tool', 'edit'],
      [2, 'tool', 'run'],
    ]);
    // Parallel calls: the latest shows, and the other once the latest ends.
    expect(snap.ide.agents[0].toolKind).toBe('run');
    emit({ type: 'agent.tool', agentId: 'c', tool: 'run', phase: 'end' });
    emit({ type: 'agent.pulse', agentId: 'c' });
    snap = session.tick();
    expect(snap.ide.agents[0].toolKind).toBe('edit');
    expect(snap.beats.slice(2).map((b) => [b.seq, b.kind, b.tool])).toEqual([
      [3, 'tool-end', 'run'],
      [4, 'talk', undefined],
    ]);
    // Waiting for you: nothing is in flight any more.
    emit({ type: 'agent', agentId: 'c', name: 'Claude', role: 'copilot', status: 'waiting', ask: 'question' });
    expect(session.tick().ide.agents[0].toolKind).toBeUndefined();
    clock.advance(5_000);
    expect(session.tick().beats).toEqual([]);
  });

  it('notes no beat for an agent the cockpit does not know, and drops a call that never ended', () => {
    const { session, emit, clock } = makeSession();
    emit({ type: 'agent.tool', agentId: 'ghost', tool: 'edit', phase: 'start' });
    emit({ type: 'agent.pulse', agentId: 'ghost' });
    expect(session.tick().beats).toEqual([]);
    emit({ type: 'agent', agentId: 'c', name: 'Claude', role: 'copilot', status: 'tool' });
    emit({ type: 'agent.tool', agentId: 'c', tool: 'web', phase: 'start' });
    expect(session.tick().ide.agents[0].toolKind).toBe('web');
    clock.advance(121_000, 1_000);
    expect(session.tick().ide.agents.find((a) => a.id === 'c')?.toolKind).toBeUndefined();
  });

  it('counts a tool call once on the Tools dial: its beat counts nothing', () => {
    const { session, emit } = makeSession();
    emit({ type: 'agent', agentId: 'c', name: 'Claude', role: 'copilot', status: 'tool' });
    emit({ type: 'agent.tool', agentId: 'c', tool: 'edit', phase: 'start' });
    emit({ type: 'agent.tool', agentId: 'c', tool: 'edit', phase: 'end' });
    expect(session.tick().activity.toolCalls).toBe(1);
  });
});

describe('world data', () => {
  it('keeps what a world pack saves in the cross-project store, tells the hosts, and forgets on null', () => {
    const globalStore = new MemoryStore();
    const { session } = makeSession({ globalStore });
    const told: Array<[string, unknown]> = [];
    session.onWorldData((packId, data) => told.push([packId, data]));
    expect(session.worldData()).toEqual({});
    expect(session.handleCommand({ type: 'saveWorldData', packId: GARDEN, data: { jars: [{ theme: 'orchard' }] } })).toBe(true);
    expect(session.worldData()).toEqual({ [GARDEN]: { jars: [{ theme: 'orchard' }] } });
    expect(globalStore.get(KEYS.worldData)).toEqual({ [GARDEN]: { jars: [{ theme: 'orchard' }] } });
    expect(told).toEqual([[GARDEN, { jars: [{ theme: 'orchard' }] }]]);
    // Another project's session finds the same garden.
    expect(makeSession({ globalStore }).session.worldData()[GARDEN]).toEqual({ jars: [{ theme: 'orchard' }] });
    expect(session.saveWorldData(GARDEN, null)).toBe(true);
    expect(session.worldData()).toEqual({});
  });

  it('refuses a pack with no world page, an unknown pack, and data that is too big', () => {
    const { session } = makeSession();
    expect(session.saveWorldData('california-coast', { x: 1 })).toBe(false);
    expect(session.saveWorldData('no-such-pack', { x: 1 })).toBe(false);
    expect(session.saveWorldData(GARDEN, 'x'.repeat(WORLD_DATA_MAX_BYTES))).toBe(false);
    expect(session.worldData()).toEqual({});
  });

  it('takes a save command from a display only as plain JSON that fits', () => {
    expect(isClientCommand({ type: 'saveWorldData', packId: GARDEN, data: { a: [1, 2] } })).toBe(true);
    expect(isClientCommand({ type: 'saveWorldData', packId: GARDEN, data: null })).toBe(true);
    expect(isClientCommand({ type: 'saveWorldData', packId: GARDEN })).toBe(false);
    expect(isClientCommand({ type: 'saveWorldData', packId: 'x'.repeat(65), data: 1 })).toBe(false);
    expect(isClientCommand({ type: 'saveWorldData', packId: GARDEN, data: 'é'.repeat(WORLD_DATA_MAX_BYTES / 2) })).toBe(false);
  });

  it('lets the SDK check sizes the way the display does', () => {
    expect(STORE_MAX_BYTES).toBe(WORLD_DATA_MAX_BYTES);
  });
});

describe('the SDK’s crew events', () => {
  /** A session's snapshot as a world hears it, with its own tags. */
  function world() {
    const s = makeSession();
    const tags = new AgentTags();
    return { ...s, snap: (): WorldSnapshot => toWorldSnapshot(s.session.tick(), tags) };
  }
  const brief = (events: WorldEvent[]) => events.map((e) => [e.type, e.tag, e.was ?? e.tool ?? e.agent?.status].filter((x) => x !== undefined).join(' '));

  it('hears an agent join, use tools, talk, change status and leave, each once and in that order', () => {
    const { emit, snap, clock } = world();
    const crew = new CrewEvents();
    emit({ type: 'agent', agentId: 'c', name: 'Claude', role: 'copilot', status: 'working' });
    emit({ type: 'agent', agentId: 'q', name: 'QA', role: 'qa', status: 'working', parentId: 'c' });
    emit({ type: 'agent.tool', agentId: 'q', tool: 'edit', phase: 'start' });
    const first = snap();
    expect(brief(crew.next(first))).toEqual(['join a1 working', 'join a2 working', 'tool a2 edit']);
    expect(crew.crew.get('a2')).toMatchObject({ parent: 'a1', role: 'qa', tool: 'edit' });
    // The same beats in the next snapshot are not heard twice.
    clock.advance(250);
    expect(brief(crew.next(snap()))).toEqual([]);
    emit({ type: 'agent.tool', agentId: 'q', tool: 'edit', phase: 'end' });
    emit({ type: 'agent.pulse', agentId: 'c' });
    emit({ type: 'agent', agentId: 'c', name: 'Claude', role: 'copilot', status: 'waiting', ask: 'question' });
    emit({ type: 'agent.remove', agentId: 'q' });
    expect(brief(crew.next(snap()))).toEqual(['status a1 working', 'tool-end a2 edit', 'talk a1 waiting', 'leave a2 working']);
  });

  it('hears a restarted host’s beats, whose numbers start again from one', () => {
    const crew = new CrewEvents();
    const snapshot = (seq: number): WorldSnapshot =>
      ({ at: seq, crew: [{ tag: 'a1', role: 'copilot', status: 'tool', since: 0 }], beats: [{ seq, at: seq, agent: 'a1', kind: 'talk' }] }) as unknown as WorldSnapshot;
    expect(crew.next(snapshot(40)).map((e) => e.type)).toEqual(['join', 'talk']);
    expect(crew.next(snapshot(40)).map((e) => e.type)).toEqual([]);
    expect(crew.next(snapshot(1)).map((e) => e.type)).toEqual(['talk']);
  });

  it('hears nothing from a display too old to send the crew', () => {
    expect(new CrewEvents().next({ at: 1 } as WorldSnapshot)).toEqual([]);
  });
});
