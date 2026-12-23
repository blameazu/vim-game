import type { Key, Pos } from './types';
import { solveShortest } from './solver';
import { missedCommands, splitCommands } from './commands';
import { EDIT_LADDER, LADDER, MAX_SESSIONS, SAMPLES, type EditSkill, type EndlessData, type EndlessModeName, type Sample, type SessionSummary, type Track } from './endlessData';
import { hasBigCount } from './endlessEdit';

export * from './endlessData';

/**
 * Endless practice: short movement rounds, one target at a time, chosen for
 * the command the player is weakest at (like keybr picks the weakest letter).
 * Each command has a mastery score from its recent rounds: how close the
 * player came to the shortest path, and how fast. When every open command is
 * mastered, the next one on the ladder opens.
 */

/** Moves whose rounds need a text longer than the window. */
export const LONG_MOVES: ReadonlySet<string> = new Set(['<C-d>', '<C-u>']);

/** A round counts as mastered speed when it took at most this long per key of the shortest path. */
export const TARGET_MS_PER_KEY = 900;
/** Edit rounds: reading the target takes longer. */
export const TARGET_MS_PER_KEY_EDIT = 1100;

export const ladderOf = (track: Track): readonly string[] => (track === 'move' ? LADDER : EDIT_LADDER);
const isEditSkill = (c: string) => (EDIT_LADDER as readonly string[]).includes(c);
const msTarget = (c: string) => (isEditSkill(c) ? TARGET_MS_PER_KEY_EDIT : TARGET_MS_PER_KEY);
/** Efficiency (shortest / used keys) that counts as mastered. */
export const TARGET_EFFICIENCY = 0.9;
/** Rounds a command needs before it can count as mastered. */
export const MIN_SAMPLES = 5;
/** Length of a sprint, in seconds. */
export const SPRINT_SECONDS = 60;
/** Rounds on one text before it changes. */
export const ROUNDS_PER_TEXT = 6;
/** Longest shortest path for a round: rounds stay short. */
const MAX_PATH = 8;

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

/**
 * How often a move comes up: weak moves much more than strong ones (the square of
 * what is missing), but a mastered move still now and then, so it stays fresh.
 */
export const focusWeight = (m: number) => (1 - Math.min(1, m)) ** 2 + 0.03;

export function pickFocus(d: EndlessData, random: () => number, track: Track = 'move'): string {
  const all = openOf(d, track);
  const hard = all.filter((c) => (d.misses[c] ?? 0) < MAX_MISSES);
  const open = hard.length > 0 ? hard : all;
  // A move with no rounds yet (just opened) comes first.
  const fresh = open.filter((c) => !d.skills[c]?.length);
  if (fresh.length > 0) return fresh.at(-1)!;
  const weights = open.map((c) => focusWeight(mastery(d.skills[c], msTarget(c))));
  let x = random() * weights.reduce((a, w) => a + w, 0);
  for (let i = 0; i < open.length; i++) {
    x -= weights[i]!;
    if (x < 0) return open[i]!;
  }
  return open.at(-1)!;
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
/** The move to practice next after a round that was not the shortest: the first move the shorter path used and the player did not. */
export function retryFocus(round: Round, keys: readonly Key[], open: readonly string[]): string | null {
  if (keys.length <= round.best.length) return null;
  return missedCommands(keys, round.best, 3).find((c) => open.includes(c)) ?? null;
}

export function makeRound(text: readonly string[], start: Pos, allowed: readonly string[], focus: string, random: () => number, tries = 5): Round | null {
  const every = spots(text);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const worth = new Set(every.map((p) => `${p.line},${p.ch}`));
  let fallback: Round | null = null;
  let from = start;
  for (let i = 0; i < tries; i++) {
    // After the first try, a start somewhere else may suit the command better (`0` from the start of a line cannot work).
    if (i > 0) from = pick(every);
    // One search gives the shortest path to every place within MAX_PATH keys (the first time a place settles).
    const found: Round[] = [];
    const seen = new Set<string>();
    solveShortest(text, from, [], allowed, {
      maxStates: 80_000,
      maxCost: MAX_PATH,
      visit: (p, cost, path) => {
        const k = `${p.line},${p.ch}`;
        if (seen.has(k)) return 'go';
        seen.add(k);
        if (cost >= 1 && worth.has(k)) {
          const keys = path();
          // Left out rather than given a longer path: the round says "shortest", and that must stay true.
          if (!hasBigCount(keys)) found.push({ text, start: from, goal: { line: p.line, ch: p.ch }, best: keys, uses: usesOf(keys), focus });
        }
        return 'go';
      },
    });
    const longer = found.filter((r) => r.best.length >= 2);
    const hits = longer.filter((r) => r.uses.includes(focus));
    if (hits.length > 0) {
      // Line moves mostly stay on the start line; half screens go about half a screen (or a whole one) away.
      const sameLine = hits.filter((r) => r.goal.line === from.line);
      const farLines = hits.filter((r) => [5, 6, 7, 11, 12, 13].includes(Math.abs(r.goal.line - from.line)));
      if (LINE_WISE.has(focus) && sameLine.length > 0 && random() < 0.75) return pick(sameLine);
      if (LONG_MOVES.has(focus) && farLines.length > 0 && random() < 0.85) return pick(farLines);
      return pick(hits);
    }
    // A fallback keeps the player's cursor where it is.
    if (i === 0) fallback = longer.length > 0 ? pick(longer) : found.length > 0 ? pick(found) : null;
  }
  return fallback;
}

/** Commands that move within a line: their rounds mostly stay on the start line. */
const LINE_WISE = new Set(['h', 'l', 'w', 'b', 'e', '0', '$', '^', 'f', 'F', 't', 'T', 'W', 'B', 'E', 'ge']);

export interface RoundResult {
  /** Keys the player typed. */
  used: number;
  /** The keys themselves, when known: moves the shorter path used and these did not count as weak. */
  keys?: readonly Key[];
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
  // A move the shorter path needed and the player did not use is the real weakness: it counts as half as efficient.
  const missed = new Set(r.keys ? missedCommands(r.keys, round.best, 3) : []);
  const skills = { ...d.skills };
  for (const c of round.uses) skills[c] = [...(skills[c] ?? []), missed.has(c) ? { ...sample, e: sample.e / 2 } : sample].slice(-SAMPLES);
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
