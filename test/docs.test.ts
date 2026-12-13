import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ACTIVITY_CONFIG } from '../src/core/activity';
import { MOMENTS } from '../src/core/moments';
import { DEFAULT_MOTION_CONFIG } from '../src/core/motion';
import { COMPACTING_MAX_MS } from '../src/core/workspace';
import { toWorldRenderState, toWorldSnapshot } from '../src/core/worldProtocol';
import { CLAUDE_HOOK_EVENTS } from '../src/extension/helpers';
import { BUILTIN_PACKS } from '../src/packs';
import { makeSession } from './helpers';

const signalMap = readFileSync(new URL('../docs/signal-map.md', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const integration = readFileSync(new URL('../docs/agent-integration.md', import.meta.url), 'utf8');

/** How the signal map writes a duration: seconds up to a minute, whole minutes after that. */
function label(ms: number): string {
  return ms > 60_000 && ms % 60_000 === 0 ? `${ms / 60_000} min` : `${ms / 1000} s`;
}

/** The table row that names a setting, e.g. `activeWindowMs`. */
function rowFor(key: string): string {
  const row = signalMap.split('\n').find((line) => line.startsWith('|') && line.includes(`\`${key}\``));
  expect(row, `docs/signal-map.md has no row for ${key}`).toBeDefined();
  return row!;
}

describe('docs/signal-map.md', () => {
  it('lists every moment', () => {
    for (const m of MOMENTS) expect(signalMap, `missing moment ${m}`).toContain(`\`${m}\``);
  });

  it('gives the activity timings the engine uses', () => {
    for (const [key, ms] of Object.entries(DEFAULT_ACTIVITY_CONFIG)) expect(rowFor(key)).toContain(`| ${label(ms)} |`);
  });

  it('gives the motion timings the engine uses', () => {
    const { scenicStopAfterMs, holdMs, defaultHoldMs, refuelMs } = DEFAULT_MOTION_CONFIG;
    expect(rowFor('scenicStopAfterMs')).toContain(`| ${label(scenicStopAfterMs)} |`);
    expect(rowFor('refuelMs')).toContain(`| ${label(refuelMs)} |`);
    const holds = [holdMs.checkpoint!, holdMs['scenic-stop']!, defaultHoldMs].map((ms) => ms / 1000).join(' · ');
    expect(rowFor('holdMs')).toContain(`| ${holds} s |`);
  });
});

describe('Claude Code hooks in the docs', () => {
  /** The rows of the "Signals coming in" table that name a hook. */
  const hookRows = signalMap.split('\n').filter((line) => line.startsWith('| `'));

  it('has a row in the signal map and the integration guide for every hook the template installs', () => {
    for (const event of CLAUDE_HOOK_EVENTS) {
      expect(hookRows.some((row) => row.includes(`\`${event}\``)), `docs/signal-map.md has no row for ${event}`).toBe(true);
      expect(integration, `docs/agent-integration.md's JSON lacks ${event}`).toContain(`"${event}": [`);
    }
    // Every hook that does something on the road is in the hook table too; the lifecycle ones need no row.
    for (const event of CLAUDE_HOOK_EVENTS.filter((e) => e !== 'SessionStart')) expect(integration, `docs/agent-integration.md's table lacks ${event}`).toMatch(new RegExp(`^\\| \`${event}\``, 'm'));
  });

  it('describes the compaction sweep and the talk light where the dashboard objects are listed', () => {
    const context = signalMap.split('\n').find((line) => line.startsWith('| Context |'));
    expect(context).toContain('`PreCompact`');
    expect(context).toContain(`${COMPACTING_MAX_MS / 60_000} min`);
    expect(signalMap.split('\n').find((line) => line.startsWith('| Radio tab |'))).toContain('`MessageDisplay`');
    expect(readme).toMatch(/\| Context \| .*compacts/);
  });
});

describe('the radio in the docs', () => {
  it('gives the Radio tab both bands', () => {
    const row = signalMap.split('\n').find((line) => line.startsWith('| Radio tab |'));
    expect(row).toBeDefined();
    expect(row).toContain('**CB**');
    expect(row).toContain('**FM**');
  });

  it("qualifies README's privacy promise with the radio, and says how to turn it off", () => {
    expect(readme).not.toMatch(/Nothing leaves your machine\. /);
    expect(readme).toContain('Nothing leaves your machine, except the internet radio you choose to play');
    expect(readme).toContain('`vibehabitat.radio.enabled`');
    expect(readme).toContain('`--no-radio`');
  });
});

interface Readout {
  id: string;
  family: string;
  world: string[];
  in?: Record<string, string>;
  places: { screen: string; n: number }[];
}

describe('the Cockpit Map readouts (docs/site/cockpit-readouts.json)', () => {
  const catalogue = JSON.parse(readFileSync(new URL('../docs/site/cockpit-readouts.json', import.meta.url), 'utf8')) as {
    habitats: { id: string }[];
    families: { id: string }[];
    readouts: Readout[];
  };

  /** True when every key on the path is there, even if the last one holds undefined right now. */
  function has(root: unknown, path: string): boolean {
    let at: unknown = root;
    for (const key of path.split('.')) {
      if (!at || typeof at !== 'object' || !(key in at)) return false;
      at = (at as Record<string, unknown>)[key];
    }
    return true;
  }

  it('names only fields a pack world really hears', () => {
    const { session } = makeSession();
    session.startJourney('california-coast', 'day-trip');
    const snapshot = toWorldSnapshot(session.tick());
    const pack = BUILTIN_PACKS[0];
    const state = toWorldRenderState({ pack, worldKey: 'k', variantId: 'v', seed: 1, timeOfDay: 'day', weather: 'clear', progress: 0.5, sceneKey: 's', env: pack.environment, behavior: 'cruise', targetSpeed: 1 });
    for (const r of catalogue.readouts) {
      for (const field of r.world) {
        const ok = field.startsWith('state.') ? has(state, field.slice(6)) : has(snapshot, field);
        expect(ok, `${r.id}: a world hears no ${field}`).toBe(true);
      }
    }
  });

  it('keeps each ID once, in a known family, with habitats that exist', () => {
    const ids = catalogue.readouts.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const families = new Set(catalogue.families.map((f) => f.id));
    const habitats = new Set(catalogue.habitats.map((h) => h.id));
    for (const r of catalogue.readouts) {
      expect(families.has(r.family), `${r.id}: family ${r.family}`).toBe(true);
      expect(r.id.startsWith(`${r.family}.`), `${r.id} is named for its family`).toBe(true);
      for (const h of Object.keys(r.in ?? {})) expect(habitats.has(h), `${r.id}: habitat ${h}`).toBe(true);
    }
  });

  it('shows every readout on at least one picture', () => {
    for (const r of catalogue.readouts) {
      // Controls are named for reference; the FM pictures need the network (--no-radio leaves them out).
      if (r.family === 'control' || r.id === 'screen.radio') continue;
      expect(r.places.length, `${r.id} is on no picture`).toBeGreaterThan(0);
    }
  });
});
