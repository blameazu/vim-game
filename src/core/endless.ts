import type { Key, Pos } from './types';
import { FINDS, MOTIONS } from './solver';
import { SCREEN_ROWS, applyMotion, initialCursor, parseMotion, type MotionCommand } from './motions';
import { missedCommands, splitCommands } from './commands';
import { DAILY_GOAL, EDIT_LADDER, editLearned, LADDER, LOG_DAYS, MAX_SESSIONS, type DayLog, SAMPLES, type EditSkill, type EndlessData, type EndlessModeName, type Sample, type SessionSummary, type Track } from './endlessData';
import { EDIT_ALLOWED, hasBigCount } from './endlessEdit';
import { reach, spots } from './endlessReach';
import { recordWeek } from './endlessWeeks';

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
/** Whether a round for this move needs a long text. With { open, gg is never the shortest way up a short one. */
export const needsLongText = (focus: string, open: readonly string[]) => LONG_MOVES.has(focus) || (focus === 'gg' && open.includes('{'));

/** A round counts as mastered speed when it took at most this long per key of the shortest path. */
export const TARGET_MS_PER_KEY = 900;
/** Edit rounds: reading the target takes longer. */
export const TARGET_MS_PER_KEY_EDIT = 1100;

export const ladderOf = (track: Track): readonly string[] => (track === 'move' ? LADDER : EDIT_LADDER);
const isEditSkill = (c: string) => (EDIT_LADDER as readonly string[]).includes(c);
const baseTarget = (c: string) => (isEditSkill(c) ? TARGET_MS_PER_KEY_EDIT : TARGET_MS_PER_KEY);

/**
 * The speed a move must reach (ms per key): the fixed target, or the player's usual speed on
 * that track if slower (stage 58). A move is mastered when it is as quick as the player's
 * others; a slow typist's speed grows with the daily pace goal instead of holding back every move.
 */
const usual = new WeakMap<EndlessData['skills'], { m: number; e: number }>();
function usualSpeed(skills: EndlessData['skills'], edit: boolean): number {
  let u = usual.get(skills);
  if (!u) {
    const median = (list: number[]) => (list.length ? list.sort((a, b) => a - b)[Math.floor(list.length / 2)]! : 0);
    const of = (edits: boolean) => median(Object.entries(skills).filter(([c]) => isEditSkill(c) === edits).flatMap(([, l]) => l.map((x) => x.t)));
    u = { m: of(false), e: of(true) };
    usual.set(skills, u);
  }
  return edit ? u.e : u.m;
}
export const msTargetOf = (d: EndlessData, c: string) => Math.max(baseTarget(c), Math.round(usualSpeed(d.skills, isEditSkill(c)) * 1.1));
/** Efficiency (shortest / used keys) that counts as mastered. */
export const TARGET_EFFICIENCY = 0.9;
/** Rounds a command needs before it can count as mastered. */
export const MIN_SAMPLES = 5;
/** Length of a sprint, in seconds. */
export const SPRINT_SECONDS = 60;
/** Rounds on one text before it changes. */
export const ROUNDS_PER_TEXT = 6;
/** Longest shortest path for a round: rounds stay short. */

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
  // A round in the fewest keys at twice the needed speed or better says more than one round (stage 131): someone
  // who already knows Vim is not held for five rounds on every move they know. Few learners play like that early.
  // Measured against the game's own target, not one raised for a slow player: their quick rounds are not this.
  const clear = Math.min(target, TARGET_MS_PER_KEY_EDIT) / CLEAR_SPEED;
  const weight = samples.reduce((a, s) => a + (s.e >= 1 && s.t <= clear ? CLEAR_WEIGHT : 1), 0);
  return score * Math.min(1, weight / MIN_SAMPLES);
}

/** A sample at this many times the target speed, in the fewest keys, counts as CLEAR_WEIGHT rounds (stage 131). */
const CLEAR_SPEED = 2;
const CLEAR_WEIGHT = 2.5;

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
    mastery: mastery(s, msTargetOf(d, command)),
    rounds: n,
    efficiency: n ? s.reduce((a, x) => a + x.e, 0) / n : null,
    msPerKey: n ? s.reduce((a, x) => a + x.t, 0) / n : null,
  };
}

/** Whether the main path has taught what a move or an edit round needs (stage 90). */
export function taught(c: string, track: Track, learned: ReadonlySet<string>): boolean {
  return track === 'move' ? learned.has(c) : (EDIT_ALLOWED[c as EditSkill] ?? []).every((k) => learned.has(k));
}

/** The command to practice next: the weakest open one, with a little variety. */
/** Rounds without the command before it stops holding back the next one. */
export const MAX_MISSES = 12;

/**
 * Rounds that asked for a move before it stops holding back the next one, mastered or not (stage 58):
 * a player who never takes to one move still gets new ones, and the weak move keeps coming up.
 */
export const MAX_ASKED = 40;

/** Whether a command no longer holds back the next one: mastered, rarely the shortest way, or asked for many times. */
export const settled = (d: EndlessData, c: string) => mastery(d.skills[c], msTargetOf(d, c)) >= 1 || (d.misses[c] ?? 0) >= MAX_MISSES || (d.asked[c] ?? 0) >= MAX_ASKED;

/**
 * How often a move comes up: weak moves much more than strong ones (the square of
 * what is missing), but a mastered move still now and then, so it stays fresh.
 */
// Stage 58: linear, so a nearly mastered move still comes up often enough to finish; and in
// pickFocus no move weighs more than all the others together (at most about half the rounds).
export const focusWeight = (m: number) => 1 - Math.min(1, m) + 0.05;

/** Whole days from one UTC date to another. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * A move not practiced for a few days comes up more (up to three times as often),
 * so the first rounds of a new day review what is getting rusty.
 */
export const staleBoost = (last: string | undefined, today: string | undefined) => {
  if (!last || !today) return 1;
  const days = daysBetween(last, today);
  return days >= 2 ? Math.min(3, 1 + (days - 1) / 2) : 1;
};

/** A move left out on the path lately is asked this much more often (stage 135). */
const WEAK_BOOST = 3;
/** Until it has been practiced here on a day after the miss: endless practice knows only days. */
const weakBoost = (d: EndlessData, c: string, weak: ReadonlyMap<string, string> | undefined) => {
  const missed = weak?.get(c);
  return missed && (d.last[c] ?? '') <= missed ? WEAK_BOOST : 1;
};

/** How mastered every move must be before the slow ones are asked more. */
const SLOW_FROM = 0.8;

/** Time per key of a move, averaged over its kept rounds. */
const timeOf = (d: EndlessData, c: string) => d.skills[c]!.reduce((a, s) => a + s.t, 0) / d.skills[c]!.length;

/**
 * Once every move in the pool is (nearly) mastered (stage 116), the slower ones come more often, as keybr asks
 * for the slowest keys: (time / median time)², kept between half and four times. Before that it is 1, so a
 * player still learning gets exactly the rounds they got before. "Nearly": a slow move sits right at the edge of
 * mastery and would switch this on and off from one round to the next.
 */
export function slowBoost(d: EndlessData, c: string, pool: readonly string[]): number {
  if (pool.length < 3 || !pool.every((m) => mastery(d.skills[m], msTargetOf(d, m)) >= SLOW_FROM)) return 1;
  const times = pool.map((m) => timeOf(d, m)).sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)]!;
  if (!(median > 0)) return 1;
  return Math.min(4, Math.max(0.5, (timeOf(d, c) / median) ** 2));
}

export function pickFocus(
  d: EndlessData,
  random: () => number,
  track: Track = 'move',
  today?: string,
  among?: readonly string[],
  learned?: ReadonlySet<string>,
  /** Moves and edits left out lately on the path, with the day (stage 135): asked more until practiced here on a later day. */
  weak?: ReadonlyMap<string, string>,
): string {
  // A chapter drill (stage 65) picks among that chapter's moves, open in endless practice or not.
  // Otherwise the open ones the main path has taught come first (stage 90): a player early on the path
  // is not asked for w before the level that teaches it. With none taught yet, all of them.
  const open = openOf(d, track);
  const known = learned ? open.filter((c) => taught(c, track, learned)) : open;
  const all = among && among.length > 0 ? [...among] : known.length > 0 ? known : open;
  const hard = all.filter((c) => (d.misses[c] ?? 0) < MAX_MISSES);
  const pool = hard.length > 0 ? hard : all;
  // A move with no rounds yet (just opened) comes first; a new player's first moves in the ladder's order (stage 90).
  const fresh = pool.filter((c) => !d.skills[c]?.length);
  if (fresh.length > 0) return fresh[0]!;
  const raw = pool.map((c) => focusWeight(mastery(d.skills[c], msTargetOf(d, c))) * staleBoost(d.last[c], today) * slowBoost(d, c, pool) * weakBoost(d, c, weak));
  const sum = raw.reduce((a, w) => a + w, 0);
  const weights = raw.map((w) => Math.min(w, sum - w));
  let x = random() * weights.reduce((a, w) => a + w, 0);
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i]!;
    if (x < 0) return pool[i]!;
  }
  return pool.at(-1)!;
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
  /** A choice round (stage 141): no command named; every way that works, fewest keys first. */
  choice?: { ways: readonly { skill: string; keys: readonly Key[] }[] };
}

/** Places worth landing on: every non-space character. */

export const usesOf = (keys: readonly Key[]): string[] => [...new Set(splitCommands(keys).flatMap((c) => c.parts))];

/**
 * A round on `text` from `start` whose shortest path (with `allowed`) uses
 * `focus` when one can be found in a few tries; otherwise any round of two or
 * more keys. Null only when no target is reachable.
 */
/** The move to practice next after a round that was not the shortest: the first move the shorter path used and the player did not. */
export function retryFocus(round: Round, keys: readonly Key[], open: readonly string[], retried: string | null = null): string | null {
  if (keys.length <= round.best.length) return null;
  const c = missedCommands(keys, round.best, 3).find((x) => open.includes(x)) ?? null;
  // Once: a retry that misses the same move again does not ask for it a third time in a row (stage 58).
  return c === retried ? null : c;
}

/**
 * Difficulty within a session (stage 51): how long the shortest path should be.
 * Three perfect rounds in a row step up; a round that is not the shortest steps down.
 */
export const LENGTH_BANDS: readonly (readonly [number, number])[] = [
  [2, 3],
  [3, 5],
  [4, 6],
  [5, 8],
];
export interface Difficulty {
  level: number;
  /** Perfect rounds in a row at this level. */
  up: number;
  /** Rounds in a row that were not the shortest (stage 58: one slip does not step down). */
  down?: number;
}
export const startDifficulty = (): Difficulty => ({ level: 1, up: 0, down: 0 });
export function adjustDifficulty(d: Difficulty, perfect: boolean): Difficulty {
  if (!perfect) return (d.down ?? 0) + 1 >= 2 ? { level: Math.max(0, d.level - 1), up: 0, down: 0 } : { level: d.level, up: 0, down: (d.down ?? 0) + 1 };
  if (d.up + 1 >= 3) return { level: Math.min(LENGTH_BANDS.length - 1, d.level + 1), up: 0, down: 0 };
  return { level: d.level, up: d.up + 1, down: 0 };
}

/**
 * True when a path has an `h` or `l` that cannot move, only to change the column that `j` and `k` keep
 * (`$lj`). Nobody types that, and real Vim keeps the column after a failed `l` (stage 101).
 */
export function hasIdleStep(text: readonly string[], from: Pos, keys: readonly Key[]): boolean {
  if (!keys.some((k) => k === 'h' || k === 'l') || !keys.some((k) => k === 'j' || k === 'k')) return false;
  let s = initialCursor(from);
  let pending: Key[] = [];
  for (const k of keys) {
    pending = [...pending, k];
    const r = parseMotion(pending);
    if (r.status === 'pending') continue;
    pending = [];
    if (r.status !== 'motion') continue;
    const next = applyMotion(text, s, r.cmd);
    if ((r.cmd.motion === 'h' || r.cmd.motion === 'l') && next.line === s.line && next.ch === s.ch) return true;
    s = next;
  }
  return false;
}

/** A path a round may show: no count nobody would type, no step that does not move. */
const natural = (text: readonly string[], from: Pos, keys: readonly Key[]) => !hasBigCount(keys) && !hasIdleStep(text, from, keys);

export function makeRound(text: readonly string[], start: Pos, allowed: readonly string[], focus: string, random: () => number, tries = 5, band?: readonly [number, number]): Round | null {
  const every = spots(text);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const worth = new Set(every.map((p) => `${p.line},${p.ch}`));
  let fallback: Round | null = null;
  let from = start;
  for (let i = 0; i < tries; i++) {
    // After the first try, a start somewhere else may suit the command better (`0` from the start of a line cannot work).
    // On a long text gg is asked for from the lower half: near the top { is shorter, and every try costs a search.
    const low = focus === 'gg' && text.length > SCREEN_ROWS ? every.filter((p) => p.line >= text.length / 2) : [];
    if (low.length > 0 && (i > 0 || from.line < text.length / 2)) from = pick(low);
    else if (i > 0) from = pick(every);
    // One search gives the shortest path to every place within MAX_PATH keys (the first time a place settles).
    const found: Round[] = [];
    const costs = new Map<string, number>();
    for (const p of reach({ text, from, allowed })) {
      const k = `${p.line},${p.ch}`;
      costs.set(k, p.cost);
      // Left out rather than given a longer path: the round says "shortest", and that must stay true.
      if (p.cost >= 1 && worth.has(k) && natural(text, from, p.keys)) found.push({ text, start: from, goal: { line: p.line, ch: p.ch }, best: [...p.keys], uses: usesOf(p.keys), focus });
    }
    const longer = found.filter((r) => r.best.length >= 2);
    let hits = longer.filter((r) => r.uses.includes(focus));
    if (hits.length === 0) hits = tiedRounds(text, from, allowed, focus, costs, random).filter((r) => worth.has(`${r.goal.line},${r.goal.ch}`));
    // The difficulty band: most rounds have a shortest path of about that length.
    // With many moves open, short texts may have no path that long: then the longest there are.
    const longest = Math.max(0, ...hits.map((r) => r.best.length));
    const lo = band ? Math.min(band[0], longest) : 0;
    const inBand = band ? hits.filter((r) => r.best.length >= lo && r.best.length <= band[1]) : [];
    if (inBand.length > 0 && random() < 0.85) {
      const sameLine = inBand.filter((r) => r.goal.line === from.line);
      if (LINE_WISE.has(focus) && sameLine.length > 0 && random() < 0.6) return pick(sameLine);
      const farLines = inBand.filter((r) => [5, 6, 7, 11, 12, 13].includes(Math.abs(r.goal.line - from.line)));
      if (LONG_MOVES.has(focus) && farLines.length > 0 && random() < 0.85) return pick(farLines);
      return pick(inBand);
    }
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

/**
 * Rounds whose path begins with the focus move and is as short as the shortest. The main search keeps one
 * path of each length, so moves that only ever tie (gg with {, 0 with ^) were almost never asked for.
 */
function tiedRounds(text: readonly string[], from: Pos, allowed: readonly string[], focus: string, costs: ReadonlyMap<string, number>, random: () => number): Round[] {
  if (!MOTIONS.some((m) => m === focus) && !FINDS.some((f) => f === focus)) return [];
  const motion = focus as MotionCommand['motion'];
  let firsts: MotionCommand[] = [{ motion }];
  if (FINDS.some((f) => f === focus)) {
    const chars = [...new Set(text[from.line])];
    firsts = Array.from({ length: Math.min(3, chars.length) }, () => ({ motion, char: chars.splice(Math.floor(random() * chars.length), 1)[0]! }));
  }
  const out: Round[] = [];
  const seen = new Set<string>();
  for (const first of firsts) {
    const to = applyMotion(text, initialCursor(from), first);
    if (to.line === from.line && to.ch === from.ch) continue;
    for (const p of reach({ text, from, allowed, first })) {
      const k = `${p.line},${p.ch}`;
      if (p.cost < 2 || costs.get(k) !== p.cost || seen.has(k)) continue;
      seen.add(k);
      if (natural(text, from, p.keys)) out.push({ text, start: from, goal: { line: p.line, ch: p.ch }, best: [...p.keys], uses: usesOf(p.keys), focus });
    }
  }
  return out;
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
 * `learned` (the main path's commands taught so far) holds back an edit whose commands it lacks; left out, nothing is held.
 */
export function addRound(d: EndlessData, round: Round, r: RoundResult, date: string, learned?: ReadonlySet<string>): { data: EndlessData; opened: string | null } {
  const sample: Sample = { e: efficiencyOf(round, r), t: Math.round(r.ms / Math.max(1, round.best.length)) };
  // A move the shorter path needed and the player did not use is the real weakness: it counts as half as efficient.
  const missed = new Set(r.keys ? missedCommands(r.keys, round.best, 3) : []);
  const skills = { ...d.skills };
  // A choice round (stage 141) asked for no command: it counts for the one it took only when the player found a way as short.
  const counts = !round.choice || r.used <= round.best.length;
  if (counts) for (const c of round.uses) skills[c] = [...(skills[c] ?? []), missed.has(c) ? { ...sample, e: sample.e / 2 } : sample].slice(-SAMPLES);
  const misses = round.choice || round.uses.includes(round.focus) ? d.misses : { ...d.misses, [round.focus]: (d.misses[round.focus] ?? 0) + 1 };
  const asked = round.choice ? d.asked : { ...d.asked, [round.focus]: (d.asked[round.focus] ?? 0) + 1 };
  const last = { ...d.last };
  if (counts) for (const c of new Set([...round.uses, round.focus])) last[c] = date;
  let data: EndlessData = { ...d, skills, misses, asked, last, log: logRound(d.log, date, round.target ? 'e' : 'm', round.best.length, r), weeks: recordWeek(d.weeks, date, round.target ? 'edit' : 'move', round.uses, sample.t), days: { ...d.days, [date]: (d.days[date] ?? 0) + 1 }, totalRounds: d.totalRounds + 1 };
  let opened: string | null = null;
  if (round.target) {
    // An edit the main path has not taught yet waits until it has (stage 87): `learned` is what it taught so far.
    // Someone who never started the path (nothing learned there) and mastered every edit so far knows Vim: no wait (stage 131).
    if (data.editOpen < EDIT_LADDER.length && editLearned(EDIT_LADDER[data.editOpen]!, learned?.size ? learned : undefined) && openEdits(data).every((c) => settled(data, c))) {
      opened = EDIT_LADDER[data.editOpen]!;
      data = { ...data, editOpen: data.editOpen + 1 };
    }
  } else if (data.open < LADDER.length && openCommands(data).every((c) => settled(data, c))) {
    opened = LADDER[data.open]!;
    data = { ...data, open: data.open + 1 };
  }
  return { data, opened };
}

function logRound(log: EndlessData['log'], date: string, t: 'm' | 'e', best: number, r: RoundResult): EndlessData['log'] {
  const day = log[date] ?? {};
  const was = day[t] ?? { r: 0, k: 0, u: 0, ms: 0 };
  const next = { ...log, [date]: { ...day, [t]: { r: was.r + 1, k: was.k + best, u: was.u + r.used, ms: was.ms + Math.round(r.ms) } } };
  const keys = Object.keys(next);
  if (keys.length <= LOG_DAYS) return next;
  for (const k of keys.sort().slice(0, keys.length - LOG_DAYS)) delete next[k];
  return next;
}

const trackKey = (track: Track) => (track === 'edit' ? 'e' : 'm');

/** Shortest-path keys per minute of a day (or of several added up). */
export const logKpm = (l: DayLog | undefined) => (l && l.ms > 0 ? Math.round((l.k * 60_000) / l.ms) : 0);

const addLogs = (list: (DayLog | undefined)[]): DayLog => list.reduce<DayLog>((a, l) => (l ? { r: a.r + l.r, k: a.k + l.k, u: a.u + l.u, ms: a.ms + l.ms } : a), { r: 0, k: 0, u: 0, ms: 0 });

/** A day counts for the pace goal and the weekly numbers once it has this many rounds. */
export const PACE_MIN_ROUNDS = 10;

/** One day of the chart: its date and the track's numbers, if played. */
export interface DayPoint {
  date: string;
  log?: DayLog;
  kpm: number;
}

/** The last `n` days up to today, played or not (gaps show as empty days). */
export function recentDays(d: EndlessData, today: string, track: Track, n = 14): DayPoint[] {
  const out: DayPoint[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = new Date(Date.parse(`${today}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10);
    const log = d.log[date]?.[trackKey(track)];
    out.push({ date, log, kpm: logKpm(log) });
  }
  return out;
}

/**
 * Today's pace goal (keys per minute): a little above the middle of the last
 * seven days played (with enough rounds), so it is reachable and still a step up.
 * Null until three such days exist.
 */
export function paceGoal(d: EndlessData, today: string, track: Track): number | null {
  const t = trackKey(track);
  const days = Object.keys(d.log)
    .filter((date) => date < today && daysBetween(date, today) <= 28 && (d.log[date]?.[t]?.r ?? 0) >= PACE_MIN_ROUNDS)
    .sort()
    .slice(-7)
    .map((date) => logKpm(d.log[date]![t]))
    .sort((a, b) => a - b);
  if (days.length < 3) return null;
  const mid = days.length % 2 ? days[(days.length - 1) / 2]! : (days[days.length / 2 - 1]! + days[days.length / 2]!) / 2;
  // The middle (stage 58): 3% above, as before, was beaten on a third of the days or fewer once
  // progress levels off (simulated players, scripts/endless-sim.ts). A day as good as usual beats it.
  return Math.round(mid);
}

/**
 * The last day before today this track was played, and its keys per minute (stage 114): what a player who
 * comes back sees first, so the new day starts from where they left off.
 */
export function lastPlayed(d: EndlessData, today: string, track: Track): { date: string; days: number; kpm: number } | null {
  const t = trackKey(track);
  const date = Object.keys(d.log)
    .filter((x) => x < today && (d.log[x]?.[t]?.r ?? 0) > 0)
    .sort()
    .at(-1);
  return date ? { date, days: daysBetween(date, today), kpm: logKpm(d.log[date]![t]) } : null;
}

/** Each open move's average time per shortest key (ms), for moves with rounds: how fast it goes now. */
export function speedsOf(d: EndlessData, track: Track): Record<string, number> {
  return Object.fromEntries(openOf(d, track).flatMap((c) => (d.skills[c]?.length ? [[c, d.skills[c]!.reduce((a, s) => a + s.t, 0) / d.skills[c]!.length]] : [])));
}

/** Today's pace so far, its goal, and whether the goal is beaten (enough rounds at or above it). */
export function paceToday(d: EndlessData, today: string, track: Track): { kpm: number; rounds: number; goal: number | null; beaten: boolean } {
  const log = d.log[today]?.[trackKey(track)];
  const kpm = logKpm(log);
  const goal = paceGoal(d, today, track);
  return { kpm, rounds: log?.r ?? 0, goal, beaten: goal !== null && (log?.r ?? 0) >= PACE_MIN_ROUNDS && kpm >= goal };
}

/** Marks today's pace goal as celebrated; true the first time it is beaten today. */
export function celebratePace(d: EndlessData, today: string, track: Track): { data: EndlessData; first: boolean } {
  const t = trackKey(track);
  if (d.paceDone[t] === today || !paceToday(d, today, track).beaten) return { data: d, first: false };
  return { data: { ...d, paceDone: { ...d.paceDone, [t]: today } }, first: true };
}

/** Keys per minute over the last seven days and the seven before them (each null without enough rounds). */
export function weekTrend(d: EndlessData, today: string, track: Track): { now: number | null; before: number | null } {
  const days = recentDays(d, today, track, 14);
  const sum = (list: DayPoint[]) => {
    const l = addLogs(list.map((p) => p.log));
    return l.r >= PACE_MIN_ROUNDS ? logKpm(l) : null;
  };
  return { now: sum(days.slice(7)), before: sum(days.slice(0, 7)) };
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
  /** Rounds done in the shortest keys. */
  perfect: number;
}

export const emptySession = (): SessionStats => ({ rounds: 0, bestKeys: 0, usedKeys: 0, ms: 0, streak: 0, maxStreak: 0, perfect: 0 });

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
    perfect: s.perfect + (perfect ? 1 : 0),
  };
}

/** Shortest-path keys per minute over `ms` (the session's time, or a sprint's full minute). */
export const kpmOf = (s: SessionStats, ms = s.ms) => (ms > 0 ? Math.round((s.bestKeys * 60_000) / ms) : 0);
export const accuracyOf = (s: SessionStats) => (s.usedKeys > 0 ? s.bestKeys / s.usedKeys : 1);

export function summarize(s: SessionStats, mode: EndlessModeName, date: string, ms = s.ms, track: Track = 'move'): SessionSummary {
  return { date, mode, track, rounds: s.rounds, kpm: kpmOf(s, ms), accuracy: Math.round(accuracyOf(s) * 100) / 100, streak: s.maxStreak };
}

/** A set: this many rounds in endless mode, then a short summary (a natural place to stop, or to go again). */
export const SET_ROUNDS = DAILY_GOAL;

/** What a set ends with. */
export interface SetSummary {
  rounds: number;
  kpm: number;
  accuracy: number;
  perfect: number;
  /** The best set before this one (0 if none). */
  best: number;
  record: boolean;
  /** The open move whose mastery rose most in the set, if any rose. */
  improved: { command: string; from: number; to: number } | null;
  /**
   * When no mastery rose (all mastered, stage 114): the move whose time per key fell most, in ms, if one fell
   * by a tenth or more. Speed keeps going up after mastery, as on keybr; this is where it shows.
   */
  faster: { command: string; from: number; to: number } | null;
  /** The player's usual pace (the daily goal, from earlier days), to read the set against; null without one. */
  usual: number | null;
  /** The weakest open move now: what the next set works on. Null when the page shows all of them at 100%. */
  weakest: string | null;
}

/** Mastery of each open move of a track, 0 to 1. */
export function masteryOf(d: EndlessData, track: Track): Record<string, number> {
  return Object.fromEntries(openOf(d, track).map((c) => [c, mastery(d.skills[c], msTargetOf(d, c))]));
}

/** The rounds of a set: the session now minus the session when the set began. */
export function setStats(start: SessionStats, now: SessionStats): SessionStats {
  return {
    rounds: now.rounds - start.rounds,
    bestKeys: now.bestKeys - start.bestKeys,
    usedKeys: now.usedKeys - start.usedKeys,
    ms: now.ms - start.ms,
    streak: now.streak,
    maxStreak: now.maxStreak,
    perfect: now.perfect - start.perfect,
  };
}

/**
 * The set's summary, and the data with the best set updated. A set on the player's own text (stage 104) is not
 * compared with the best: its text may be far easier or harder than the game's.
 */
export function finishSet(d: EndlessData, track: Track, set: SessionStats, before: Record<string, number>, own = false, opts: { speeds?: Record<string, number>; today?: string } = {}): { data: EndlessData; summary: SetSummary } {
  const t = track === 'edit' ? 'e' : 'm';
  const kpm = kpmOf(set);
  const best = d.bestSet[t] ?? 0;
  const now = masteryOf(d, track);
  let improved: SetSummary['improved'] = null;
  for (const [c, to] of Object.entries(now)) {
    const from = before[c] ?? 0;
    if (to - from >= 0.05 && (!improved || to - from > improved.to - improved.from)) improved = { command: c, from, to };
  }
  let faster: SetSummary['faster'] = null;
  if (!improved && opts.speeds) {
    const after = speedsOf(d, track);
    for (const [c, from] of Object.entries(opts.speeds)) {
      const to = after[c];
      if (to === undefined || (d.skills[c]?.length ?? 0) < MIN_SAMPLES || to > from * 0.9) continue;
      if (!faster || from - to > faster.from - faster.to) faster = { command: c, from: Math.round(from), to: Math.round(to) };
    }
  }
  const weakest = Object.entries(now).sort((a, b) => a[1] - b[1])[0];
  const summary: SetSummary = {
    rounds: set.rounds,
    kpm,
    accuracy: Math.round(accuracyOf(set) * 100),
    perfect: set.perfect,
    best,
    record: !own && kpm > best,
    improved,
    faster,
    usual: opts.today ? paceGoal(d, opts.today, track) : null,
    weakest: weakest && Math.round(weakest[1] * 100) < 100 ? weakest[0] : null,
  };
  return { data: summary.record ? { ...d, bestSet: { ...d.bestSet, [t]: kpm } } : d, summary };
}
