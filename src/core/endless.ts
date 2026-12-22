import type { Key, Pos } from './types';
import { solveShortest } from './solver';
import { splitCommands } from './commands';
import { EDIT_LADDER, EDIT_START, type EditSkill } from './endlessEdit';

/**
 * Endless practice: short movement rounds, one target at a time, chosen for
 * the command the player is weakest at (like keybr picks the weakest letter).
 * Each command has a mastery score from its recent rounds: how close the
 * player came to the shortest path, and how fast. When every open command is
 * mastered, the next one on the ladder opens.
 */

/** Commands in the order they open. The first `START` are open from the beginning. */
export const LADDER = ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$', '^', 'f', 'F', 't', 'T', 'gg', 'G', '}', '{', 'count', 'W', 'B', 'E', 'ge'] as const;
// Left out: `;` `,` and `%` are almost never on a shortest path to one target, so rounds cannot ask for them.
export const START = 6;

/** A round counts as mastered speed when it took at most this long per key of the shortest path. */
export const TARGET_MS_PER_KEY = 900;
/** Edit rounds: reading the target takes longer. */
export const TARGET_MS_PER_KEY_EDIT = 1100;

/** Movement rounds or edit rounds: each has its own ladder. */
export type Track = 'move' | 'edit';
export const ladderOf = (track: Track): readonly string[] => (track === 'move' ? LADDER : EDIT_LADDER);
const isEditSkill = (c: string) => (EDIT_LADDER as readonly string[]).includes(c);
const msTarget = (c: string) => (isEditSkill(c) ? TARGET_MS_PER_KEY_EDIT : TARGET_MS_PER_KEY);
/** Efficiency (shortest / used keys) that counts as mastered. */
export const TARGET_EFFICIENCY = 0.9;
/** Recent rounds kept per command. */
export const SAMPLES = 12;
/** Rounds a command needs before it can count as mastered. */
export const MIN_SAMPLES = 5;
/** Rounds a day for the daily goal. */
export const DAILY_GOAL = 30;
/** Length of a sprint, in seconds. */
export const SPRINT_SECONDS = 60;
/** Rounds on one text before it changes. */
export const ROUNDS_PER_TEXT = 6;
/** Longest shortest path for a round: rounds stay short. */
const MAX_PATH = 8;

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
const MAX_SESSIONS = 30;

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

export const openCommands = (d: EndlessData): string[] => LADDER.slice(0, d.open);
export const openEdits = (d: EndlessData): EditSkill[] => EDIT_LADDER.slice(0, d.editOpen);
export const openOf = (d: EndlessData, track: Track): string[] => (track === 'move' ? openCommands(d) : openEdits(d));

/**
 * Mastery of a command, 0 to 1: efficiency and speed of its recent rounds,
 * each measured against its target, scaled down while there are few rounds.
 */
export function mastery(samples: readonly Sample[] | undefined, target = TARGET_MS_PER_KEY): number {
  if (!samples || samples.length === 0) return 0;
  const n = samples.length;
  const e = samples.reduce((a, s) => a + s.e, 0) / n;
  const t = samples.reduce((a, s) => a + s.t, 0) / n;
  const score = Math.min(1, e / TARGET_EFFICIENCY) * Math.min(1, target / Math.max(1, t));
  return score * Math.min(1, n / MIN_SAMPLES);
}

export interface SkillView {
  command: string;
  mastery: number;
  rounds: number;
  /** Average efficiency, 0 to 1, or null without rounds. */
  efficiency: number | null;
  /** Average ms per shortest key, or null without rounds. */
  msPerKey: number | null;
}

export function skillView(d: EndlessData, command: string): SkillView {
  const s = d.skills[command] ?? [];
  const n = s.length;
  return {
    command,
    mastery: mastery(s, msTarget(command)),
    rounds: n,
    efficiency: n ? s.reduce((a, x) => a + x.e, 0) / n : null,
    msPerKey: n ? s.reduce((a, x) => a + x.t, 0) / n : null,
  };
}

/** The command to practice next: the weakest open one, with a little variety. */
/** Rounds without the command before it stops holding back the next one. */
export const MAX_MISSES = 12;

/** Whether a command no longer holds back the next one: mastered, or rarely the shortest way. */
export const settled = (d: EndlessData, c: string) => mastery(d.skills[c], msTarget(c)) >= 1 || (d.misses[c] ?? 0) >= MAX_MISSES;

export function pickFocus(d: EndlessData, random: () => number, track: Track = 'move'): string {
  const all = openOf(d, track);
  const hard = all.filter((c) => (d.misses[c] ?? 0) < MAX_MISSES);
  const open = hard.length > 0 ? hard : all;
  if (random() < 0.2) return open[Math.floor(random() * open.length)]!;
  let best = open[0]!;
  let low = Infinity;
  for (const c of open) {
    // Ties go to the newest command, so a new command gets practiced first.
    const m = mastery(d.skills[c], msTarget(c));
    if (m <= low) {
      low = m;
      best = c;
    }
  }
  return best;
}

export interface Round {
  text: readonly string[];
  start: Pos;
  /** Movement: the target. Edit: where the suggested edit starts. */
  goal: Pos;
  /** Edit rounds: the text to make. */
  target?: readonly string[];
  /** A shortest path with the open commands. */
  best: Key[];
  /** Commands the shortest path uses (names as in the allowed list). */
  uses: string[];
  focus: string;
}

/** Places worth landing on: every non-space character. */
function spots(lines: readonly string[]): Pos[] {
  const out: Pos[] = [];
  lines.forEach((line, i) => {
    for (let ch = 0; ch < line.length; ch++) if (line[ch] !== ' ') out.push({ line: i, ch });
  });
  return out;
}

export const usesOf = (keys: readonly Key[]): string[] => [...new Set(splitCommands(keys).flatMap((c) => c.parts))];

/**
 * A round on `text` from `start` whose shortest path (with `allowed`) uses
 * `focus` when one can be found in a few tries; otherwise any round of two or
 * more keys. Null only when no target is reachable.
 */
export function makeRound(text: readonly string[], start: Pos, allowed: readonly string[], focus: string, random: () => number, tries = 40): Round | null {
  const every = spots(text);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  let fallback: Round | null = null;
  let from = start;
  for (let i = 0; i < tries; i++) {
    // Half way through, a start somewhere else may suit the command better (`0` from the start of a line cannot work).
    if (i === Math.floor(tries / 2)) from = pick(every);
    const others = every.filter((p) => p.line !== from.line || p.ch !== from.ch);
    if (others.length === 0) return fallback;
    const sameLine = others.filter((p) => p.line === from.line);
    const goal = LINE_WISE.has(focus) && sameLine.length > 0 && random() < 0.75 ? pick(sameLine) : pick(others);
    const sol = solveShortest(text, from, [goal], allowed, { maxStates: 60_000 });
    if (!sol || sol.keys.length === 0 || sol.keys.length > MAX_PATH) continue;
    const uses = usesOf(sol.keys);
    const round: Round = { text, start: from, goal, best: sol.keys, uses, focus };
    if (sol.keys.length >= 2 && uses.includes(focus)) return round;
    // A fallback keeps the player's cursor where it is.
    if (from === start && (!fallback || (fallback.best.length < 2 && sol.keys.length >= 2))) fallback = round;
  }
  return fallback;
}

/** Commands that move within a line: their rounds mostly stay on the start line. */
const LINE_WISE = new Set(['h', 'l', 'w', 'b', 'e', '0', '$', '^', 'f', 'F', 't', 'T', 'W', 'B', 'E', 'ge']);

export interface RoundResult {
  /** Keys the player typed. */
  used: number;
  /** Milliseconds from the round appearing to landing on the target. */
  ms: number;
}

export const efficiencyOf = (round: Round, r: RoundResult) => Math.min(1, round.best.length / Math.max(1, r.used));

/**
 * Add a finished round: a sample for every command its shortest path uses,
 * the day count, and a new command when every open one is mastered.
 * Returns the new data and the command that opened, if any.
 */
export function addRound(d: EndlessData, round: Round, r: RoundResult, date: string): { data: EndlessData; opened: string | null } {
  const sample: Sample = { e: efficiencyOf(round, r), t: Math.round(r.ms / Math.max(1, round.best.length)) };
  const skills = { ...d.skills };
  for (const c of round.uses) skills[c] = [...(skills[c] ?? []), sample].slice(-SAMPLES);
  const misses = round.uses.includes(round.focus) ? d.misses : { ...d.misses, [round.focus]: (d.misses[round.focus] ?? 0) + 1 };
  let data: EndlessData = { ...d, skills, misses, days: { ...d.days, [date]: (d.days[date] ?? 0) + 1 }, totalRounds: d.totalRounds + 1 };
  let opened: string | null = null;
  if (round.target) {
    if (data.editOpen < EDIT_LADDER.length && openEdits(data).every((c) => settled(data, c))) {
      opened = EDIT_LADDER[data.editOpen]!;
      data = { ...data, editOpen: data.editOpen + 1 };
    }
  } else if (data.open < LADDER.length && openCommands(data).every((c) => settled(data, c))) {
    opened = LADDER[data.open]!;
    data = { ...data, open: data.open + 1 };
  }
  return { data, opened };
}

export function addSession(d: EndlessData, s: SessionSummary): EndlessData {
  if (s.rounds === 0) return d;
  return {
    ...d,
    sessions: [...d.sessions, s].slice(-MAX_SESSIONS),
    bestStreak: Math.max(d.bestStreak, s.streak),
    bestSprint: s.mode === 'sprint' && s.track !== 'edit' ? Math.max(d.bestSprint, s.kpm) : d.bestSprint,
    bestEditSprint: s.mode === 'sprint' && s.track === 'edit' ? Math.max(d.bestEditSprint, s.kpm) : d.bestEditSprint,
  };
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

/** Running numbers for a session. */
export interface SessionStats {
  rounds: number;
  bestKeys: number;
  usedKeys: number;
  /** Milliseconds spent in finished rounds. */
  ms: number;
  streak: number;
  maxStreak: number;
}

export const emptySession = (): SessionStats => ({ rounds: 0, bestKeys: 0, usedKeys: 0, ms: 0, streak: 0, maxStreak: 0 });

export function addToSession(s: SessionStats, round: Round, r: RoundResult): SessionStats {
  const perfect = r.used <= round.best.length;
  const streak = perfect ? s.streak + 1 : 0;
  return {
    rounds: s.rounds + 1,
    bestKeys: s.bestKeys + round.best.length,
    usedKeys: s.usedKeys + r.used,
    ms: s.ms + r.ms,
    streak,
    maxStreak: Math.max(s.maxStreak, streak),
  };
}

/** Shortest-path keys per minute over `ms` (the session's time, or a sprint's full minute). */
export const kpmOf = (s: SessionStats, ms = s.ms) => (ms > 0 ? Math.round((s.bestKeys * 60_000) / ms) : 0);
export const accuracyOf = (s: SessionStats) => (s.usedKeys > 0 ? s.bestKeys / s.usedKeys : 1);

export function summarize(s: SessionStats, mode: EndlessModeName, date: string, ms = s.ms, track: Track = 'move'): SessionSummary {
  return { date, mode, track, rounds: s.rounds, kpm: kpmOf(s, ms), accuracy: Math.round(accuracyOf(s) * 100) / 100, streak: s.maxStreak };
}
