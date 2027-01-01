/**
 * What endless practice saves, and the two ladders it is measured against. Apart from the
 * rest (endless.ts), because the home screen shows today's rounds without loading the practice.
 */

import { emptyDusk, readDusk, type DuskData } from './duskData';
import { isNewer } from './isNewer';

/** Commands in the order they open. The first `START` are open from the beginning. */
export const LADDER = ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$', '^', 'f', 'F', 't', 'T', 'gg', 'G', '}', '{', 'count', 'W', 'B', 'E', 'ge', '<C-d>', '<C-u>', '+', '-', 'gE', '*', '#'] as const;
// Half screens come last (stage 36): appended, so saved progress keeps the moves it had open.
// Stage 65: line starts (+ -) and gE from chapter 21, appended too. Stage 72: * and #, once the solver was fast
// enough (before, they made the search for rounds about ten times slower).
// Left out: `;` `,` and `%` are almost never on a shortest path to one target, so rounds cannot ask for them.
export const START = 6;

/** Edit moves in the order they open. The first `EDIT_START` are open from the beginning. */
// Stage 65: ~, >>, C, gU and ci( from chapters 7, 10 and 15, appended.
// Stage 120: everyday edits the path teaches (chapters 5, 6, 17, 19), appended so saved ladders keep their place.
// Stage 148: dap (chapter 19), a whole block of lines.
export const EDIT_LADDER = ['x', 'dd', 'r', 'A', 'dw', 'cw', 'D', 'o', 'I', 'J', 'ciw', 'daw', 'O', 'ci"', '<C-a>', '<C-v>', '~', '>>', 'C', 'gU', 'ci(', '.', 'n.', 'q', 'cgn', 'xp', 'ddp', 'yyp', 'S', 'da"', 'dap'] as const;
// Stage 87: one change in several places, appended in the order the main path teaches them: . (chapter 8),
// n with . (chapters 4 and 8), a short macro (chapter 12), cgn with . (chapter 18).
export type EditSkill = (typeof EDIT_LADDER)[number];

/** Edits that open in endless practice only once the main path has taught these commands (stage 87). */
export const EDIT_NEEDS: Partial<Record<EditSkill, readonly string[]>> = { '.': ['.'], 'n.': ['n', '.'], q: ['q', '@'], cgn: ['gn', '.'], xp: ['x', 'p'], ddp: ['dd', 'p'], yyp: ['yy', 'p'], S: ['S'], 'da"': ['a"'], dap: ['ap'] };
/** Whether an edit may open, for a player who has learned `learned` (all, when not known). */
export const editLearned = (skill: string, learned?: ReadonlySet<string>) => !learned || (EDIT_NEEDS[skill as EditSkill] ?? []).every((c) => learned.has(c));
export const EDIT_START = 3;

/** How the main path names a command, for the endless move or edit that practices it (stage 65). */
const DRILL_NAMES: Record<string, string> = {
  '1-9': 'count',
  '<<': '>>',
  gu: 'gU',
  gUU: 'gU',
  guu: 'gU',
  iw: 'ciw',
  aw: 'daw',
  'i"': 'ci"',
  'i(': 'ci(',
  'i{': 'ci(',
  'i[': 'ci(',
  d: 'dw',
  c: 'cw',
  '<C-x>': '<C-a>',
  // Stage 87: chapters 8, 12 and 18 (the same name: . and q).
  gn: 'cgn',
  '@': 'q',
  '@@': 'q',
  // Stage 120.
  p: 'ddp',
  yy: 'yyp',
  cc: 'S',
  'a"': 'da"',
  // Stage 148.
  ap: 'dap',
};

/** The endless moves and edits that practice a chapter's commands (its other commands have no rounds). */
export function drillOf(commands: readonly string[]): { moves: string[]; edits: EditSkill[] } {
  const names = [...new Set(commands.map((c) => DRILL_NAMES[c] ?? c))];
  return {
    moves: names.filter((c) => (LADDER as readonly string[]).includes(c)),
    edits: names.filter((c): c is EditSkill => (EDIT_LADDER as readonly string[]).includes(c)),
  };
}

/** Movement rounds or edit rounds: each has its own ladder. */
export type Track = 'move' | 'edit';

/** Recent rounds kept per command. */
export const SAMPLES = 12;
/** Rounds a day for the daily goal: one set (stage 56; was 30, which did not match the 25-round set). */
export const DAILY_GOAL = 25;

export interface Sample {
  /** Shortest keys / used keys, at most 1. */
  e: number;
  /** Milliseconds per key of the shortest path. */
  t: number;
}

/** One day of one track: rounds, shortest-path keys, keys used and time (stage 44). */
export interface DayLog {
  r: number;
  k: number;
  u: number;
  ms: number;
}

/** Days kept in the log. */
export const LOG_DAYS = 120;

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

/** A finished daily set (stage 54). */
export interface DailySetResult {
  /** Shortest-path keys per minute: the same rounds for everyone, so it ranks by time. */
  kpm: number;
  ms: number;
  /** Rounds done in the shortest number of keys. */
  perfect: number;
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
  /** Rounds that asked for each move (stage 58): a move asked for many times stops holding back the next. */
  asked: Record<string, number>;
  /** Finished rounds per UTC date. */
  days: Record<string, number>;
  totalRounds: number;
  bestStreak: number;
  /** Best sprint score (kpm), movement and edit. */
  bestSprint: number;
  bestEditSprint: number;
  /** Most recent last, at most 30. */
  sessions: SessionSummary[];
  /** Per UTC date and track (m moves, e edits): what the speed chart and the daily pace goal read (stage 44). */
  log: Record<string, { m?: DayLog; e?: DayLog }>;
  /** The UTC date each command was last practiced: moves not seen for days come back (stage 44). */
  last: Record<string, string>;
  /** The date the daily pace goal was last beaten, per track, so it is celebrated once a day. */
  paceDone: { m?: string; e?: string };
  /** Best set (SET_ROUNDS rounds in a row in endless mode), keys per minute, per track (stage 51). */
  bestSet: { m?: number; e?: number };
  /** The best result of each daily set played, by UTC date (stage 54). */
  dailySets: Record<string, DailySetResult>;
  /**
   * Per week (the Monday's UTC date) and track, each command practiced that week: the sum of its rounds' ms per
   * key and how many rounds (stage 125). The profile compares weeks on the same commands. Missing before stage 125.
   */
  weeks: Record<string, { m?: WeekMoves; e?: WeekMoves }>;
  /** Runs before dark (stage 154). */
  dusk: DuskData;
}

/** Command → [sum of ms per shortest key over its rounds, rounds] (stage 125). */
export type WeekMoves = Record<string, [number, number]>;
/** Weeks kept (stage 125): a little over three months. */
export const WEEKS = 16;

export const STORAGE_KEY = 'vim-path-coach/endless';
export const MAX_SESSIONS = 30;
/** Daily sets whose result is kept. */
export const DAILY_SETS = 60;

export const emptyEndless = (): EndlessData => ({ v: 1, open: START, editOpen: EDIT_START, skills: {}, misses: {}, asked: {}, days: {}, totalRounds: 0, bestStreak: 0, bestSprint: 0, bestEditSprint: 0, sessions: [], log: {}, last: {}, paceDone: {}, bestSet: {}, dailySets: {}, weeks: {}, dusk: emptyDusk() });

const num = (x: unknown, d = 0) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function dayLog(x: unknown): DayLog | undefined {
  if (!isObject(x)) return undefined;
  const l = { r: num(x.r), k: num(x.k), u: num(x.u), ms: num(x.ms) };
  return l.r > 0 && l.ms > 0 ? l : undefined;
}

function parseLog(x: unknown): EndlessData['log'] {
  const out: EndlessData['log'] = {};
  if (!isObject(x)) return out;
  for (const date of Object.keys(x).filter((k) => DATE.test(k)).sort().slice(-LOG_DAYS)) {
    const day = x[date];
    if (!isObject(day)) continue;
    const m = dayLog(day.m);
    const e = dayLog(day.e);
    if (m || e) out[date] = { ...(m && { m }), ...(e && { e }) };
  }
  return out;
}

const dates = (x: unknown): Record<string, string> => (isObject(x) ? Object.fromEntries(Object.entries(x).filter((e): e is [string, string] => typeof e[1] === 'string' && DATE.test(e[1]))) : {});

function weekMoves(x: unknown): WeekMoves | undefined {
  if (!isObject(x)) return undefined;
  const out: WeekMoves = {};
  for (const [c, v] of Object.entries(x)) if (Array.isArray(v) && num(v[0]) > 0 && num(v[1]) > 0) out[c] = [num(v[0]), num(v[1])];
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseWeeks(x: unknown): EndlessData['weeks'] {
  const out: EndlessData['weeks'] = {};
  if (!isObject(x)) return out;
  for (const week of Object.keys(x).filter((k) => DATE.test(k)).sort().slice(-WEEKS)) {
    const w = x[week];
    if (!isObject(w)) continue;
    const m = weekMoves(w.m);
    const e = weekMoves(w.e);
    if (m || e) out[week] = { ...(m && { m }), ...(e && { e }) };
  }
  return out;
}

function parseDailySets(x: unknown): EndlessData['dailySets'] {
  const out: EndlessData['dailySets'] = {};
  if (!isObject(x)) return out;
  for (const date of Object.keys(x).filter((k) => DATE.test(k)).sort().slice(-DAILY_SETS)) {
    const r = x[date];
    if (isObject(r) && num(r.kpm) > 0 && num(r.ms) > 0) out[date] = { kpm: num(r.kpm), ms: num(r.ms), perfect: num(r.perfect) };
  }
  return out;
}

/** Read stored data; anything unreadable starts fresh (the main save is not touched). */
export function parseEndless(text: string | null): EndlessData {
  try {
    return readEndless(JSON.parse(text ?? 'null'));
  } catch {
    return emptyEndless();
  }
}

/** The same for data that is no longer text: another device's part of the cloud save (stage 71). */
export function readEndless(data: unknown): EndlessData {
  try {
    const raw = data as Partial<EndlessData> | null;
    if (!raw || (raw.v !== 1 && !isNewer(raw.v, 1))) return emptyEndless();
    const skills: Record<string, Sample[]> = {};
    for (const [k, list] of Object.entries(raw.skills ?? {}))
      if (Array.isArray(list)) skills[k] = list.filter((s) => s && typeof s.e === 'number' && typeof s.t === 'number').slice(-SAMPLES);
    return {
      v: 1,
      open: Math.min(LADDER.length, Math.max(START, num(raw.open, START))),
      editOpen: Math.min(EDIT_LADDER.length, Math.max(EDIT_START, num(raw.editOpen, EDIT_START))),
      skills,
      misses: raw.misses && typeof raw.misses === 'object' ? { ...raw.misses } : {},
      asked: isObject(raw.asked) ? Object.fromEntries(Object.entries(raw.asked).filter((e): e is [string, number] => num(e[1]) > 0)) : {},
      days: raw.days && typeof raw.days === 'object' ? { ...raw.days } : {},
      totalRounds: num(raw.totalRounds),
      bestStreak: num(raw.bestStreak),
      bestSprint: num(raw.bestSprint),
      bestEditSprint: num(raw.bestEditSprint),
      sessions: Array.isArray(raw.sessions) ? raw.sessions.slice(-MAX_SESSIONS) : [],
      // Missing before stage 44: an empty log.
      log: parseLog(raw.log),
      last: dates(raw.last),
      paceDone: dates(raw.paceDone),
      dailySets: parseDailySets(raw.dailySets),
      // Missing before stage 125.
      weeks: parseWeeks(raw.weeks),
      dusk: readDusk(raw.dusk),
      bestSet: isObject(raw.bestSet) ? { ...(num(raw.bestSet.m) > 0 && { m: num(raw.bestSet.m) }), ...(num(raw.bestSet.e) > 0 && { e: num(raw.bestSet.e) }) } : {},
    };
  } catch {
    return emptyEndless();
  }
}

/** Each command that goes well here (stage 75), with the last day it was practiced: a review need not ask for it at once. */
export function wentWell(d: EndlessData): Record<string, string> {
  const well = (list: readonly Sample[]) => list.length >= SAMPLES / 2 && list.reduce((n, s) => n + s.e, 0) / list.length >= 0.9;
  return Object.fromEntries(Object.entries(d.last).filter(([c]) => well(d.skills[c] ?? [])));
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
