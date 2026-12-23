/**
 * What endless practice saves, and the two ladders it is measured against. Apart from the
 * rest (endless.ts), because the home screen shows today's rounds without loading the practice.
 */

/** Commands in the order they open. The first `START` are open from the beginning. */
export const LADDER = ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$', '^', 'f', 'F', 't', 'T', 'gg', 'G', '}', '{', 'count', 'W', 'B', 'E', 'ge', '<C-d>', '<C-u>'] as const;
// Half screens come last (stage 36): appended, so saved progress keeps the moves it had open.
// Left out: `;` `,` and `%` are almost never on a shortest path to one target, so rounds cannot ask for them.
export const START = 6;

/** Edit moves in the order they open. The first `EDIT_START` are open from the beginning. */
export const EDIT_LADDER = ['x', 'dd', 'r', 'A', 'dw', 'cw', 'D', 'o', 'I', 'J', 'ciw', 'daw', 'O', 'ci"', '<C-a>', '<C-v>'] as const;
export type EditSkill = (typeof EDIT_LADDER)[number];
export const EDIT_START = 3;

/** Movement rounds or edit rounds: each has its own ladder. */
export type Track = 'move' | 'edit';

/** Recent rounds kept per command. */
export const SAMPLES = 12;
/** Rounds a day for the daily goal. */
export const DAILY_GOAL = 30;

export interface Sample {
  /** Shortest keys / used keys, at most 1. */
  e: number;
  /** Milliseconds per key of the shortest path. */
  t: number;
}

export type EndlessModeName = 'endless' | 'sprint';

export interface SessionSummary {
  /** UTC date. */
  date: string;
  mode: EndlessModeName;
  /** Missing in sessions from before stage 30: movement. */
  track?: Track;
  rounds: number;
  /** Shortest-path keys per minute of finished rounds: the "WPM" of this mode. */
  kpm: number;
  /** Shortest keys / used keys over the session, 0 to 1. */
  accuracy: number;
  streak: number;
}

export interface EndlessData {
  v: 1;
  /** How many ladder commands are open (at least START). */
  open: number;
  /** How many edit moves are open (at least EDIT_START). */
  editOpen: number;
  skills: Record<string, Sample[]>;
  /** Rounds asked to practice a command whose shortest path did not use it (some commands rarely are the shortest way). */
  misses: Record<string, number>;
  /** Finished rounds per UTC date. */
  days: Record<string, number>;
  totalRounds: number;
  bestStreak: number;
  /** Best sprint score (kpm), movement and edit. */
  bestSprint: number;
  bestEditSprint: number;
  /** Most recent last, at most 30. */
  sessions: SessionSummary[];
}

export const STORAGE_KEY = 'vim-path-coach/endless';
export const MAX_SESSIONS = 30;

export const emptyEndless = (): EndlessData => ({ v: 1, open: START, editOpen: EDIT_START, skills: {}, misses: {}, days: {}, totalRounds: 0, bestStreak: 0, bestSprint: 0, bestEditSprint: 0, sessions: [] });

const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);

/** Read stored data; anything unreadable starts fresh (the main save is not touched). */
export function parseEndless(text: string | null): EndlessData {
  if (!text) return emptyEndless();
  try {
    const raw = JSON.parse(text) as Partial<EndlessData>;
    if (!raw || raw.v !== 1) return emptyEndless();
    const skills: Record<string, Sample[]> = {};
    for (const [k, list] of Object.entries(raw.skills ?? {}))
      if (Array.isArray(list)) skills[k] = list.filter((s) => s && typeof s.e === 'number' && typeof s.t === 'number').slice(-SAMPLES);
    return {
      v: 1,
      open: Math.min(LADDER.length, Math.max(START, num(raw.open, START))),
      editOpen: Math.min(EDIT_LADDER.length, Math.max(EDIT_START, num(raw.editOpen, EDIT_START))),
      skills,
      misses: raw.misses && typeof raw.misses === 'object' ? { ...raw.misses } : {},
      days: raw.days && typeof raw.days === 'object' ? { ...raw.days } : {},
      totalRounds: num(raw.totalRounds),
      bestStreak: num(raw.bestStreak),
      bestSprint: num(raw.bestSprint),
      bestEditSprint: num(raw.bestEditSprint),
      sessions: Array.isArray(raw.sessions) ? raw.sessions.slice(-MAX_SESSIONS) : [],
    };
  } catch {
    return emptyEndless();
  }
}

const prevDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Days in a row, up to today, that reached the daily goal (today counts once reached; an unfinished today does not break it). */
export function dayStreak(d: EndlessData, today: string): number {
  let n = 0;
  let day = (d.days[today] ?? 0) >= DAILY_GOAL ? today : prevDay(today);
  while ((d.days[day] ?? 0) >= DAILY_GOAL) {
    n++;
    day = prevDay(day);
  }
  return n;
}
