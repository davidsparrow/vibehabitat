import type { HostToWorld, WorldAgent, WorldPrefs, WorldRenderState, WorldSnapshot, WorldToHost } from '../../../src/core/worldProtocol';
import type { AgentStatus, ToolKind } from '../../../src/core/events';
import type { DisplayMode } from '../../../src/core/protocol';
import type { JourneyPack } from '../../../src/core/packs';
import type { RendererStats } from '../../../src/core/renderState';

/**
 * The world-side half of the VibeHabitat world protocol, for a world page running inside a
 * VibeHabitat display. No dependencies; built as the global `VibeHabitatWorld` (sdk/world/dist) and
 * vendored into each world pack. A world calls `connect` once; the display drives it from there.
 *
 *   const vt = VibeHabitatWorld.connect({ onState, onSnapshot, onEvent, onStart, onStop, onCapture: () => canvas });
 *   vt.sendStats({ fps, pixelRatio, speed });
 *   vt.save({ harvests: 3 });   // and next time: init.store, or vt.store
 */

/**
 * Something that just happened to one agent, by its tag. `join`, `leave` and `status` come from the
 * crew in each snapshot; `tool`, `tool-end` and `talk` from its beats, each once.
 */
export interface WorldEvent {
  type: 'join' | 'leave' | 'status' | 'tool' | 'tool-end' | 'talk';
  /** The agent's tag, e.g. `a2`: the same for all its events. */
  tag: string;
  /** The agent as the world last heard of it; for `leave`, as it was. */
  agent?: WorldAgent;
  /** With `status`: the status before. */
  was?: AgentStatus;
  /** With `tool` and `tool-end`: what kind of call. */
  tool?: ToolKind;
  at: number;
}

/**
 * Turns each snapshot's crew and beats into events: an agent joining, leaving or changing status, and
 * each beat once though it comes in several snapshots. Joins come first and leaves last, so a world
 * always hears of an agent before its beats and its beats before it leaves.
 */
export class CrewEvents {
  private known = new Map<string, WorldAgent>();
  private lastSeq = 0;

  /** The agents present now, by tag. */
  get crew(): ReadonlyMap<string, WorldAgent> {
    return this.known;
  }

  next(snapshot: WorldSnapshot): WorldEvent[] {
    // A display older than the crew sends neither.
    if (!snapshot.crew) return [];
    const at = snapshot.at;
    const out: WorldEvent[] = [];
    const now = new Map(snapshot.crew.map((a) => [a.tag, a]));
    for (const [tag, agent] of now) {
      const before = this.known.get(tag);
      if (!before) out.push({ type: 'join', tag, agent, at });
      else if (before.status !== agent.status) out.push({ type: 'status', tag, agent, was: before.status, at });
    }
    const beats = snapshot.beats ?? [];
    // Numbers that went back down mean a restarted host: count from its beats again.
    if (beats.length && Math.max(...beats.map((b) => b.seq)) < this.lastSeq) this.lastSeq = 0;
    for (const b of beats) {
      if (b.seq <= this.lastSeq) continue;
      this.lastSeq = b.seq;
      out.push({ type: b.kind, tag: b.agent, agent: now.get(b.agent) ?? this.known.get(b.agent), at: b.at, ...(b.tool ? { tool: b.tool } : {}) });
    }
    for (const [tag, agent] of this.known) if (!now.has(tag)) out.push({ type: 'leave', tag, agent, at });
    this.known = now;
    return out;
  }
}

/** The most a world may save, as JSON (the display's WORLD_DATA_MAX_BYTES). */
export const STORE_MAX_BYTES = 32 * 1024;

export interface WorldHandlers {
  /**
   * The pack manifest, the display's prefs and mode, before anything else; `store` is what this world
   * saved last time with `save`, or undefined.
   */
  onInit?(init: { manifest: JourneyPack; prefs: WorldPrefs; mode: DisplayMode; protocol: number; store: unknown }): void;
  onState?(state: WorldRenderState): void;
  onSnapshot?(snapshot: WorldSnapshot): void;
  /** Each agent joining, leaving or changing status, each tool call and each time it talks; before `onSnapshot`. */
  onEvent?(event: WorldEvent): void;
  onPrefs?(prefs: WorldPrefs): void;
  /** `work` means: draw almost nothing (the renderer runs at 4 fps there). */
  onMode?(mode: DisplayMode): void;
  onStart?(): void;
  onStop?(): void;
  /** The canvas to hand back for "Capture my workplace", or nothing. */
  onCapture?(): HTMLCanvasElement | OffscreenCanvas | undefined;
  onDispose?(): void;
}

export interface WorldLink {
  /** At most one a second reaches the display; it reads speed (m/s) for the sound and fps for Settings. */
  sendStats(stats: RendererStats): void;
  /** A file from the pack folder, e.g. `assets/sprites.webp`, fetched by the display. */
  asset(path: string): Promise<Blob>;
  /** Tell the display something went wrong; it may fall back to the scenic drive. */
  error(message: string): void;
  /**
   * Keep this for the world's next start, on this display or another: plain JSON, at most
   * STORE_MAX_BYTES; `null` forgets it. Save when something worth keeping changes; the display
   * passes on at most one save every two seconds, the latest. False if it is not JSON or too big.
   */
  save(data: unknown): boolean;
  /** What the world saved last: from `init`, then from each `save`. */
  readonly store: unknown;
  /** The agents present now, by tag, as of the last snapshot. */
  readonly crew: ReadonlyMap<string, WorldAgent>;
  readonly protocol: number;
  readonly manifest: JourneyPack | undefined;
}

const PROTOCOL = 1;

export function connect(handlers: WorldHandlers): WorldLink {
  const parent = window.parent;
  let manifest: JourneyPack | undefined;
  let lastStatsAt = 0;
  let nextAsset = 1;
  let store: unknown;
  const crew = new CrewEvents();
  const assets = new Map<number, { resolve: (b: Blob) => void; reject: (e: Error) => void }>();
  const post = (msg: WorldToHost, transfer?: Transferable[]) => {
    if (transfer) parent.postMessage(msg, '*', transfer);
    else parent.postMessage(msg, '*');
  };

  window.addEventListener('message', (e: MessageEvent) => {
    if (e.source !== parent) return;
    const m = e.data as HostToWorld | undefined;
    if (!m || typeof m !== 'object' || m.vt !== 'host') return;
    switch (m.t) {
      case 'init':
        if (m.v < PROTOCOL) {
          post({ vt: 'world', t: 'error', message: `this world needs world protocol ${PROTOCOL}; the display speaks ${m.v}` });
          return;
        }
        manifest = m.manifest;
        store = m.store;
        handlers.onInit?.({ manifest: m.manifest, prefs: m.prefs, mode: m.mode, protocol: m.v, store });
        break;
      case 'state':
        handlers.onState?.(m.state);
        break;
      case 'snapshot': {
        const events = crew.next(m.snapshot);
        if (handlers.onEvent) for (const ev of events) handlers.onEvent(ev);
        handlers.onSnapshot?.(m.snapshot);
        break;
      }
      case 'prefs':
        handlers.onPrefs?.(m.prefs);
        break;
      case 'mode':
        handlers.onMode?.(m.mode);
        break;
      case 'start':
        handlers.onStart?.();
        break;
      case 'stop':
        handlers.onStop?.();
        break;
      case 'capture': {
        const source = handlers.onCapture?.();
        if (!source) {
          post({ vt: 'world', t: 'frame', id: m.id, bitmap: null });
          break;
        }
        createImageBitmap(source).then(
          (bitmap) => post({ vt: 'world', t: 'frame', id: m.id, bitmap }, [bitmap]),
          () => post({ vt: 'world', t: 'frame', id: m.id, bitmap: null }),
        );
        break;
      }
      case 'asset': {
        const waiting = assets.get(m.id);
        assets.delete(m.id);
        if (!waiting) break;
        if (m.data) waiting.resolve(new Blob([m.data], { type: m.type ?? 'application/octet-stream' }));
        else waiting.reject(new Error('asset not found'));
        break;
      }
      case 'dispose':
        handlers.onDispose?.();
        break;
    }
  });

  post({ vt: 'world', t: 'ready', v: PROTOCOL });

  return {
    protocol: PROTOCOL,
    get manifest() {
      return manifest;
    },
    get store() {
      return store;
    },
    get crew() {
      return crew.crew;
    },
    save(data) {
      let json: string | undefined;
      try {
        json = JSON.stringify(data);
      } catch {
        return false;
      }
      if (data === undefined || typeof json !== 'string' || new TextEncoder().encode(json).length > STORE_MAX_BYTES) return false;
      // A copy, so changing the object afterwards changes nothing saved.
      store = JSON.parse(json);
      post({ vt: 'world', t: 'save', data: store });
      return true;
    },
    sendStats(stats) {
      const now = performance.now();
      if (now - lastStatsAt < 1000) return;
      lastStatsAt = now;
      post({ vt: 'world', t: 'stats', stats: { fps: Math.round(stats.fps), pixelRatio: stats.pixelRatio, speed: stats.speed } });
    },
    asset(path) {
      return new Promise<Blob>((resolve, reject) => {
        const id = nextAsset++;
        assets.set(id, { resolve, reject });
        post({ vt: 'world', t: 'asset', id, path });
        setTimeout(() => {
          if (assets.delete(id)) reject(new Error('asset timed out'));
        }, 15000);
      });
    },
    error(message) {
      post({ vt: 'world', t: 'error', message: String(message).slice(0, 500) });
    },
  };
}
