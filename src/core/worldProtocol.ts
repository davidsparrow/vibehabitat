import type { ActivityState } from './activity';
import type { AlertKind } from './attention';
import type { AgentAsk, AgentRole, AgentStatus, ToolKind } from './events';
import type { Moment } from './moments';
import type { Behavior, JourneyPhase, StopReason } from './motion';
import type { EnvParams, JourneyPack, SceneKind, TimeOfDay, Weather } from './packs';
import { isWorldData, type ClientPrefs, type DisplayMode, type Gear, type TourSnapshot } from './protocol';
import type { RenderState, RendererStats } from './renderState';

/**
 * The contract between a display and a world loaded from a pack: an HTML page running in a
 * sandboxed iframe (`sandbox="allow-scripts"`, no same-origin), driven over postMessage.
 *
 * The world hears what the compiled-in worlds hear, and nothing a stranger's page should not:
 * no file names, no diagnostics text, no pull-request titles, no agent words, no keys. Both
 * sides tag their messages (`vt: 'host'` and `vt: 'world'`) so neither can be mistaken for the
 * display's own host messages. The world-side helper (sdk/world) speaks this for authors.
 */

/** Bumped only when a field is renamed or removed; adding optional fields never bumps it. */
export const WORLD_PROTOCOL = 1;

/** What a world may know about the journey: where it is and what the light is like. */
export interface WorldJourney {
  progress: number;
  phase: JourneyPhase;
  scene: { index: number; kind: SceneKind };
  variantId: string;
  timeOfDay: TimeOfDay;
  arrivalTimeOfDay?: TimeOfDay;
  weather: Weather;
  /** Milliseconds of productive work and of travel so far: what a world "builds towards something" from. */
  productiveMs: number;
  travelMs: number;
}

/**
 * One agent as a world knows it: a tag in place of its name and id, its place in the crew and what it is
 * doing. A world draws one character per agent and keeps it by its tag.
 */
export interface WorldAgent {
  /** `a1`, `a2`…: the same in every snapshot and beat while the agent is around; means nothing outside the world. */
  tag: string;
  /** The agent it works for, by tag: a crew agent under its co-pilot. Absent for a co-pilot. */
  parent?: string;
  /** `copilot` for an agent you talk to; a crew agent's job: `nav`, `eng`, `qa`, `comms`, `ops` or `crew`. */
  role: AgentRole;
  status: AgentStatus;
  /** While waiting: what for. */
  ask?: AgentAsk;
  /** The kind of tool call it has in flight. */
  tool?: ToolKind;
  /** When its status began. */
  since: number;
  /** When it last said something (never what). */
  talkedAt?: number;
  compacting?: boolean;
}

/** A tool call starting or ending, or the agent talking: what an agent's status can't show. */
export interface WorldBeat {
  /** Counts up; a beat comes in several snapshots in a row, so a world skips a `seq` it has seen. */
  seq: number;
  at: number;
  /** The agent's tag. */
  agent: string;
  kind: 'tool' | 'tool-end' | 'talk';
  tool?: ToolKind;
}

export interface WorldSnapshot {
  at: number;
  journey: WorldJourney | null;
  motion: {
    behavior: Behavior;
    targetSpeed: number;
    stopped: boolean;
    stopReason?: StopReason;
    hazard: boolean;
  };
  activity: {
    state: ActivityState;
    gear: Gear;
    devActivity: number;
    agentActivity: number;
    agentsWorking: number;
    toolCalls: number;
    errorIntensity: number;
    warning: boolean;
    reviewing: boolean;
    /** How full the agent's context window is, 0 to 1, or null when unknown. */
    context: number | null;
    waitingAsk?: AgentAsk;
    compacting: boolean;
  };
  moments: Moment[];
  /** The kinds of alert that hold right now, most urgent first; never their text. */
  alerts: AlertKind[];
  diagnostics: { errors: number; warnings: number };
  /** Agents the display knows about, by status only. */
  agents: { working: number; waiting: number; blocked: number; total: number };
  /** Each agent, by its tag, in the order they came; a crew agent names its parent's tag. */
  crew: WorldAgent[];
  /** The beats of the last few seconds, oldest first. */
  beats: WorldBeat[];
  results: { test?: 'pass' | 'fail'; build?: 'pass' | 'fail'; lint?: 'pass' | 'fail' };
}

/** The display settings a world honours. Keys and the radio stay on the display. */
export type WorldPrefs = Pick<ClientPrefs, 'reducedMotion' | 'staticScenery' | 'noCameraMotion' | 'noWeather' | 'highContrast' | 'fps' | 'lowGpu'>;

/** The render state without the pack object: the world has its own manifest from `init`. */
export type WorldRenderState = Omit<RenderState, 'pack' | 'env'> & { packId: string; cruiseSpeed: number; env: EnvParams };

export type HostToWorld = { vt: 'host' } & (
  /** `store` is what this world saved last time (with `save`), on any display; absent if it never saved. */
  | { t: 'init'; v: number; manifest: JourneyPack; prefs: WorldPrefs; mode: DisplayMode; store?: unknown }
  | { t: 'state'; state: WorldRenderState }
  | { t: 'snapshot'; snapshot: WorldSnapshot }
  | { t: 'prefs'; prefs: WorldPrefs }
  | { t: 'mode'; mode: DisplayMode }
  | { t: 'start' }
  | { t: 'stop' }
  | { t: 'capture'; id: number }
  /** The bytes of a file the world asked for from its own pack folder. `data` is undefined when it isn't there. */
  | { t: 'asset'; id: number; data?: ArrayBuffer; type?: string }
  | { t: 'dispose' }
);

export type WorldToHost = { vt: 'world' } & (
  | { t: 'ready'; v: number }
  | { t: 'stats'; stats: RendererStats }
  | { t: 'frame'; id: number; bitmap: ImageBitmap | null }
  | { t: 'asset'; id: number; path: string }
  | { t: 'error'; message: string }
  /** Keep this for the world's next start: plain JSON up to WORLD_DATA_MAX_BYTES, or `null` to forget. */
  | { t: 'save'; data: unknown }
);

export function isWorldToHost(raw: unknown): raw is WorldToHost {
  if (!raw || typeof raw !== 'object') return false;
  const m = raw as Record<string, unknown>;
  if (m.vt !== 'world') return false;
  switch (m.t) {
    case 'ready':
      return typeof m.v === 'number';
    case 'stats': {
      const s = m.stats as Record<string, unknown> | undefined;
      return !!s && typeof s.fps === 'number' && typeof s.pixelRatio === 'number' && typeof s.speed === 'number';
    }
    case 'frame':
      return typeof m.id === 'number';
    case 'asset':
      return typeof m.id === 'number' && typeof m.path === 'string';
    case 'error':
      return typeof m.message === 'string';
    case 'save':
      return isWorldData(m.data);
    default:
      return false;
  }
}

export function isHostToWorld(raw: unknown): raw is HostToWorld {
  if (!raw || typeof raw !== 'object') return false;
  const m = raw as Record<string, unknown>;
  return m.vt === 'host' && typeof m.t === 'string';
}

/** A world may load a page's worth of asset bytes per request, no more. */
export const WORLD_ASSET_MAX_BYTES = 16 * 1024 * 1024;

/**
 * Gives each agent the tag a world follows it by: `a1`, `a2`… in the order this display first sees them.
 * A tag says nothing about the agent; a world can't turn it back into a name or a session.
 */
export class AgentTags {
  private readonly tags = new Map<string, string>();
  private next = 0;

  tag(id: string): string {
    let tag = this.tags.get(id);
    if (!tag) {
      tag = `a${++this.next}`;
      this.tags.set(id, tag);
    }
    return tag;
  }

  /** Once it knows many, forgets the agents that are gone. Their tags are never given out again. */
  prune(present: ReadonlySet<string>, max = 256): void {
    if (this.tags.size <= max) return;
    for (const id of [...this.tags.keys()]) if (!present.has(id)) this.tags.delete(id);
  }
}

/** One display's tags, kept across worlds so a world swapped in finds the same agents. */
const displayTags = new AgentTags();

/** What crosses into the frame: the snapshot with every word about the project removed. */
export function toWorldSnapshot(s: TourSnapshot, tags: AgentTags = displayTags): WorldSnapshot {
  const j = s.journey;
  const agents = s.ide.agents;
  tags.prune(new Set([...agents.map((a) => a.id), ...s.beats.map((b) => b.agentId)]));
  const crew: WorldAgent[] = agents.map((a) => ({
    tag: tags.tag(a.id),
    ...(a.parentId ? { parent: tags.tag(a.parentId) } : {}),
    role: a.role,
    status: a.status,
    ...(a.ask ? { ask: a.ask } : {}),
    ...(a.toolKind ? { tool: a.toolKind } : {}),
    since: a.since,
    ...(a.lastOutputAt !== undefined ? { talkedAt: a.lastOutputAt } : {}),
    ...(a.compacting ? { compacting: true } : {}),
  }));
  const beats: WorldBeat[] = s.beats.map((b) => ({ seq: b.seq, at: b.at, agent: tags.tag(b.agentId), kind: b.kind, ...(b.tool ? { tool: b.tool } : {}) }));
  const count = (status: string) => agents.filter((a) => a.status === status).length;
  const verdict = (k: 'test' | 'build' | 'lint'): 'pass' | 'fail' | undefined => {
    const r = s.ide.results[k];
    if (!r) return undefined;
    return r.ok ? 'pass' : 'fail';
  };
  return {
    at: s.at,
    journey: j
      ? {
          progress: j.progress,
          phase: j.phase,
          scene: { index: j.scene.index, kind: j.scene.kind },
          variantId: j.variantId,
          timeOfDay: j.timeOfDay,
          arrivalTimeOfDay: j.arrivalTimeOfDay,
          weather: j.weather,
          productiveMs: j.productiveMs,
          travelMs: j.travelMs,
        }
      : null,
    motion: {
      behavior: s.motion.behavior,
      targetSpeed: s.motion.targetSpeed,
      stopped: s.motion.stopped,
      stopReason: s.motion.stopReason,
      hazard: s.motion.hazard,
    },
    activity: {
      state: s.activity.state,
      gear: s.activity.gear,
      devActivity: s.activity.devActivity,
      agentActivity: s.activity.agentActivity,
      agentsWorking: s.activity.agentsWorking,
      toolCalls: s.activity.toolCalls,
      errorIntensity: s.activity.errorIntensity,
      warning: s.activity.warning,
      reviewing: s.activity.reviewing,
      context: s.activity.context,
      waitingAsk: s.activity.waitingAsk,
      compacting: agents.some((a) => a.compacting === true),
    },
    moments: [...s.moments],
    alerts: s.attention.map((a) => a.kind),
    diagnostics: { errors: s.ide.diagnostics.errors, warnings: s.ide.diagnostics.warnings },
    agents: { working: count('working') + count('tool'), waiting: count('waiting'), blocked: count('error'), total: agents.length },
    crew,
    beats,
    results: { test: verdict('test'), build: verdict('build'), lint: verdict('lint') },
  };
}

export function toWorldPrefs(p: ClientPrefs): WorldPrefs {
  return {
    reducedMotion: p.reducedMotion,
    staticScenery: p.staticScenery,
    noCameraMotion: p.noCameraMotion,
    noWeather: p.noWeather,
    highContrast: p.highContrast,
    fps: p.fps,
    lowGpu: p.lowGpu,
  };
}

export function toWorldRenderState(st: RenderState): WorldRenderState {
  const { pack, ...rest } = st;
  return { ...rest, packId: pack.id, cruiseSpeed: pack.cruiseSpeed };
}
