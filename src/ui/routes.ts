import type { Key, PlayMode, PlayRecord } from '../core/types';
import type { GrowthChange } from '../core/growth';
import type { ChapterDone } from '../core/newcomer';
import { DAILY_SET_VERSION, dailyPath, isDate, utcDate } from '../core/daily';

/**
 * Screens and their addresses. Every screen has a path under the site's base
 * (`/vim-game/` on GitHub Pages), so the browser's back and forward buttons and
 * reloading work. GitHub Pages serves 404.html (a copy of index.html) for the
 * paths it does not know, so the game opens on any of them.
 */

type Known = { keys: Key[]; proven: boolean; mine: boolean };

/** The three parts of the player's page. */
export type ProfileTab = 'growth' | 'records' | 'settings';
export const PROFILE_TABS: readonly ProfileTab[] = ['growth', 'records', 'settings'];

export type Screen =
  | { name: 'select' }
  | { name: 'profile'; tab: ProfileTab }
  | { name: 'leaderboard'; levelId?: string }
  | { name: 'endless'; daily?: { date: string; vs?: number }; chapter?: number; own?: true }
  | { name: 'windows' }
  | { name: 'dusk' }
  | { name: 'realVim' }
  | { name: 'chapters' }
  | { name: 'play'; levelId: string; attempt: number; mode?: PlayMode }
  | { name: 'result'; levelId: string; record: PlayRecord; known: Known; improvedFrom?: number; mode?: PlayMode; growth: GrowthChange; earned: string[]; quests: string[]; chapterDone?: ChapterDone; invite?: boolean; again?: boolean };

/** Pages that moved in stage 10: their old addresses still open the new place. */
const MOVED = new Map<string, Screen>([
  ['dojo', { name: 'profile', tab: 'growth' }],
  ['stats', { name: 'profile', tab: 'records' }],
  ['map', { name: 'leaderboard' }],
]);

function modeQuery(mode: PlayMode | undefined): string {
  if (!mode) return '';
  const q = new URLSearchParams();
  if (mode.kind === 'daily') {
    q.set('daily', mode.date);
    q.set('tier', mode.tier);
  } else if (mode.kind === 'review') {
    q.set('review', mode.command);
    if (mode.blind) q.set('memory', '1');
  } else if (mode.kind === 'task') q.set('task', '1');
  else if (mode.kind === 'kata') q.set('kata', mode.set);
  else return '';
  return `?${q.toString()}`;
}

function modeFrom(search: string): PlayMode | undefined {
  const q = new URLSearchParams(search);
  const daily = q.get('daily');
  const tier = q.get('tier');
  if (daily && isDate(daily) && (tier === 'beginner' || tier === 'advanced')) return { kind: 'daily', date: daily, tier };
  const review = q.get('review');
  if (review) return { kind: 'review', command: review, ...(q.has('memory') ? { blind: true } : {}) };
  if (q.has('task')) return { kind: 'task' };
  const kata = q.get('kata');
  if (kata) return { kind: 'kata', set: kata };
  return undefined;
}

const SANDBOX = /^sandbox-(\d+)$/;
const GOLF = /^golf-(\d{4}-\d{2}-\d{2})$/;

/** The address of a screen, relative to the base (no leading slash). */
export function pathOf(s: Screen): string {
  switch (s.name) {
    case 'select':
      return '';
    case 'profile':
      return s.tab === 'growth' ? 'profile' : `profile/${s.tab}`;
    case 'endless':
      return s.daily ? dailyPath(s.daily.date, s.daily.vs) : s.chapter !== undefined ? `endless/chapter/${s.chapter}` : s.own ? 'endless/own' : 'endless';
    case 'windows':
      return 'windows';
    case 'dusk':
      return 'before-dark';
    case 'chapters':
      return 'chapters';
    case 'realVim':
      return 'real-vim';
    case 'leaderboard':
      return s.levelId ? `leaderboard/${encodeURIComponent(s.levelId)}` : 'leaderboard';
    case 'play': {
      const sandbox = SANDBOX.exec(s.levelId);
      if (sandbox) return `practice/${sandbox[1]}`;
      const golf = GOLF.exec(s.levelId);
      if (golf) return `shortest/${golf[1]}`;
      return `levels/${encodeURIComponent(s.levelId)}${modeQuery(s.mode)}`;
    }
    case 'result':
      if (GOLF.test(s.levelId)) return `shortest/${GOLF.exec(s.levelId)![1]}/result`;
      return `levels/${encodeURIComponent(s.levelId)}/result${modeQuery(s.mode)}`;
  }
}

/**
 * The screen for an address. A result page cannot be rebuilt from its address
 * (the play is in the page's history entry), so without it the level opens again.
 */
export function screenOf(path: string, search: string): Screen {
  let parts: string[];
  try {
    parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return { name: 'select' }; // a broken % code, from a link cut off or typed wrong
  }
  const [head, id, tail] = parts;
  if (!head) return { name: 'select' };
  const moved = parts.length === 1 && MOVED.get(head);
  if (moved) return moved;
  if (head === 'profile' && parts.length <= 2) {
    if (!id) return { name: 'profile', tab: 'growth' };
    if ((PROFILE_TABS as readonly string[]).includes(id) && id !== 'growth') return { name: 'profile', tab: id as ProfileTab };
  }
  if (head === 'endless' && parts.length === 1) return { name: 'endless' };
  // Practice on the player's own text (stage 104). The text itself is never in the address.
  if (head === 'endless' && id === 'own' && parts.length === 2) return { name: 'endless', own: true };
  if (head === 'windows' && parts.length === 1) return { name: 'windows' };
  if (head === 'before-dark' && parts.length === 1) return { name: 'dusk' };
  // A chapter's commands (stage 65).
  if (head === 'endless' && id === 'chapter' && parts.length === 3 && /^\d{1,2}$/.test(tail ?? '')) return { name: 'endless', chapter: Number(tail) };
  // Today's set, or a friend's set with their speed to race (stage 54). The date comes after the ?, so that
  // every date is the one real page chat apps can preview (src/site/pages.ts). Stage 54 put it in the path: those links still open.
  if (head === 'endless' && id === 'daily' && parts.length <= 3) {
    const q = new URLSearchParams(search);
    const date = tail ?? q.get('date') ?? utcDate(new Date());
    if (!isDate(date)) return { name: 'select' };
    const vs = Number(q.get('vs'));
    // A speed from other rounds (an older version of the set) is not compared (stage 101).
    const same = Number(q.get('s') ?? '1') === DAILY_SET_VERSION;
    return { name: 'endless', daily: { date, ...(same && Number.isInteger(vs) && vs > 0 && vs < 10_000 ? { vs } : {}) } };
  }
  if (head === 'chapters' && parts.length === 1) return { name: 'chapters' };
  if (head === 'real-vim' && parts.length === 1) return { name: 'realVim' };
  if (head === 'leaderboard' && parts.length <= 2) return id ? { name: 'leaderboard', levelId: id } : { name: 'leaderboard' };
  if (head === 'shortest' && id && isDate(id) && (parts.length === 2 || (parts.length === 3 && tail === 'result')))
    return { name: 'play', levelId: `golf-${id}`, attempt: 0, mode: { kind: 'golf', date: id } };
  if (head === 'practice') return { name: 'play', levelId: `sandbox-${Number(id) || 0}`, attempt: 0 };
  if (head === 'levels' && id && (parts.length === 2 || (parts.length === 3 && tail === 'result'))) {
    const mode = modeFrom(search);
    return { name: 'play', levelId: id, attempt: 0, ...(mode ? { mode } : {}) };
  }
  return { name: 'select' };
}

/** Whether two screens are the same page (a restart is the same page). */
