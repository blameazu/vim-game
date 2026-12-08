import type { Key, PlayMode, PlayRecord } from '../core/types';
import type { GrowthChange } from '../core/growth';

/**
 * Screens and their addresses. Every screen has a path under the site's base
 * (`/vim-game/` on GitHub Pages), so the browser's back and forward buttons and
 * reloading work. GitHub Pages serves 404.html (a copy of index.html) for the
 * paths it does not know, so the game opens on any of them.
 */

type Known = { keys: Key[]; proven: boolean; mine: boolean };

export type Screen =
  | { name: 'select' }
  | { name: 'stats' }
  | { name: 'dojo' }
  | { name: 'profile' }
  | { name: 'map' }
  | { name: 'leaderboard'; levelId?: string }
  | { name: 'play'; levelId: string; attempt: number; mode?: PlayMode }
  | { name: 'result'; levelId: string; record: PlayRecord; known: Known; mode?: PlayMode; growth: GrowthChange; earned: string[]; quests: string[] };

const SIMPLE = ['stats', 'dojo', 'profile', 'map'] as const;

function modeQuery(mode: PlayMode | undefined): string {
  if (!mode) return '';
  const q = new URLSearchParams();
  if (mode.kind === 'daily') {
    q.set('daily', mode.date);
    q.set('tier', mode.tier);
  } else if (mode.kind === 'review') q.set('review', mode.command);
  else if (mode.kind === 'task') q.set('task', '1');
  else q.set('kata', mode.set);
  return `?${q.toString()}`;
}

function modeFrom(search: string): PlayMode | undefined {
  const q = new URLSearchParams(search);
  const daily = q.get('daily');
  const tier = q.get('tier');
  if (daily && (tier === 'beginner' || tier === 'advanced')) return { kind: 'daily', date: daily, tier };
  const review = q.get('review');
  if (review) return { kind: 'review', command: review };
  if (q.has('task')) return { kind: 'task' };
  const kata = q.get('kata');
  if (kata) return { kind: 'kata', set: kata };
  return undefined;
}

const SANDBOX = /^sandbox-(\d+)$/;

/** The address of a screen, relative to the base (no leading slash). */
export function pathOf(s: Screen): string {
  switch (s.name) {
    case 'select':
      return '';
    case 'leaderboard':
      return s.levelId ? `leaderboard/${encodeURIComponent(s.levelId)}` : 'leaderboard';
    case 'play': {
      const sandbox = SANDBOX.exec(s.levelId);
      if (sandbox) return `practice/${sandbox[1]}`;
      return `levels/${encodeURIComponent(s.levelId)}${modeQuery(s.mode)}`;
    }
    case 'result':
      return `levels/${encodeURIComponent(s.levelId)}/result${modeQuery(s.mode)}`;
    default:
      return s.name;
  }
}

/**
 * The screen for an address. A result page cannot be rebuilt from its address
 * (the play is in the page's history entry), so without it the level opens again.
 */
export function screenOf(path: string, search: string): Screen {
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const [head, id, tail] = parts;
  if (!head) return { name: 'select' };
  if ((SIMPLE as readonly string[]).includes(head) && parts.length === 1) return { name: head as (typeof SIMPLE)[number] };
  if (head === 'leaderboard' && parts.length <= 2) return id ? { name: 'leaderboard', levelId: id } : { name: 'leaderboard' };
  if (head === 'practice') return { name: 'play', levelId: `sandbox-${Number(id) || 0}`, attempt: 0 };
  if (head === 'levels' && id && (parts.length === 2 || (parts.length === 3 && tail === 'result'))) {
    const mode = modeFrom(search);
    return { name: 'play', levelId: id, attempt: 0, ...(mode ? { mode } : {}) };
  }
  return { name: 'select' };
}

/** Whether two screens are the same page (a restart is the same page). */
export const samePage = (a: Screen, b: Screen) => pathOf(a) === pathOf(b);
