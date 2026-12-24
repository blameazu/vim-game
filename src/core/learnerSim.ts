/**
 * Simulated learners who forget (stage 99): does endless practice make someone faster and more
 * accurate over a month, and would another way of choosing moves do better?
 *
 * Unlike endlessSim.ts (which plays real rounds through the solver), rounds here are abstract:
 * a focus move, sometimes a second move, and a length. That makes a month of practice take
 * milliseconds, so many players, seeds and rules can be compared. The game's own code still keeps
 * the score (addRound, mastery, opening the next move, the retry rule); only the choice of the next
 * move can be swapped for an alternative.
 *
 * The learner model, per move (assumptions, not measurements):
 * - Knowing it: the chance to think of the move when it is the best way. Starts at the profile's
 *   `find` when the move opens (the main path taught it), grows when it is used and, less, when the
 *   shortest path is shown after missing it.
 * - Memory: stability S in days; recall R = exp(-days since last use / S). A use after a gap
 *   grows S much more than one the same day (the spacing effect); a miss shrinks it. Starts at 1 day.
 *   The chance to use the move is knowing × (0.4 + 0.6 R): a forgotten move is sometimes found again.
 * - Speed: per key, from the profile's first to its best speed by a power law of uses (exponent 0.35);
 *   thinking time shrinks with practice and grows when recall is low.
 * - Hurrying: a profile may trade accuracy for speed when the game asks for speed (`hurry`).
 */
import { LADDER, addRound, emptyEndless, focusWeight, mastery, msTargetOf, openCommands, slowBoost, MAX_MISSES, daysBetween, logKpm, type EndlessData, type Round } from './endless';
import { rng } from '../levels/kata';

export interface Learner {
  name: string;
  /** Chance to think of a newly opened move, and how much each use adds to it (of what is missing). */
  find: number;
  learn: number;
  /** ms before the first key, and per key at first and at best. */
  think: number;
  key: number;
  keyBest: number;
  /** How fast memory grows: 1 is the default; a forgetful player has less. */
  memory: number;
  /** Rounds per day played, and which days of the week (0 = the first day) are played. */
  rounds: number;
  days: readonly number[];
  /** Extra chance of a slip when the game's measure pushes speed (0 for a careful player). */
  hurry?: number;
}

export const LEARNERS: readonly Learner[] = [
  { name: 'steady beginner', find: 0.5, learn: 0.06, think: 2500, key: 420, keyBest: 230, memory: 1, rounds: 25, days: [0, 1, 2, 3, 4, 5, 6] },
  { name: 'weekdays only', find: 0.55, learn: 0.06, think: 1800, key: 320, keyBest: 190, memory: 1, rounds: 25, days: [0, 1, 2, 3, 4] },
  { name: 'forgetful, twice a week', find: 0.5, learn: 0.05, think: 2200, key: 380, keyBest: 220, memory: 0.5, rounds: 40, days: [0, 3] },
  { name: 'fast typist who hurries', find: 0.6, learn: 0.07, think: 800, key: 170, keyBest: 110, memory: 1, rounds: 50, days: [0, 1, 2, 3, 4, 5, 6], hurry: 0.15 },
  { name: 'quick learner, short sessions', find: 0.65, learn: 0.1, think: 1200, key: 250, keyBest: 150, memory: 1.3, rounds: 10, days: [0, 1, 2, 3, 4, 5, 6] },
];

/** What the player really knows of one move (hidden from the game). */
interface Memory {
  know: number;
  stability: number;
  /** Day of the last use (a fraction: rounds within a day are minutes apart). */
  last: number;
  uses: number;
}

/** How the next move is chosen. `current` is the game's own pickFocus. */
export interface Policy {
  name: string;
  /** Weight of a move from its mastery (0 to 1) and the days since it was last asked for. */
  weight: (m: number, idleDays: number | null) => number;
  /** A missed move comes back this many rounds later (1: the next round, as now; 0: not at all). */
  retryAfter: number;
}

const current: Policy['weight'] = (m, idle) => focusWeight(m) * (idle === null ? 1 : idle >= 2 ? Math.min(3, 1 + (idle - 1) / 2) : 1);

export const POLICIES: readonly Policy[] = [
  { name: 'current', weight: current, retryAfter: 1 },
  { name: 'no comeback for idle moves', weight: (m) => focusWeight(m), retryAfter: 1 },
  { name: 'weak moves squared', weight: (m, idle) => current(Math.min(1, m), idle) ** 2, retryAfter: 1 },
  // Mastery fades with the days a move was not asked for: half after a week (as the player's memory does).
  { name: 'mastery fades when idle', weight: (m, idle) => focusWeight(m * (idle === null ? 1 : 0.5 ** (idle / 7))), retryAfter: 1 },
  { name: 'missed move 3 rounds later', weight: current, retryAfter: 3 },
  { name: 'no retry', weight: current, retryAfter: 0 },
];

/** Recall of a move after `days` without it. */
const recall = (m: Memory, day: number) => Math.exp(-(day - m.last) / m.stability);

function choose(d: EndlessData, p: Policy, random: () => number, today: string): string {
  const pool0 = openCommands(d);
  const hard = pool0.filter((c) => (d.misses[c] ?? 0) < MAX_MISSES);
  const pool = hard.length > 0 ? hard : pool0;
  const fresh = pool.filter((c) => !d.skills[c]?.length);
  if (fresh.length > 0) return fresh[0]!;
  // Slower moves among (nearly) mastered ones come more often, whatever the rule (stage 116), as in the game.
  const raw = pool.map((c) => p.weight(mastery(d.skills[c], msTargetOf(d, c)), d.last[c] ? daysBetween(d.last[c]!, today) : null) * slowBoost(d, c, pool));
  const sum = raw.reduce((a, w) => a + w, 0);
  const weights = raw.map((w) => Math.min(w, sum - w));
  let x = random() * weights.reduce((a, w) => a + w, 0);
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i]!;
    if (x < 0) return pool[i]!;
  }
  return pool.at(-1)!;
}

/** The player's real ability over every move of the ladder, on a given day (a test with no practice). */
export interface Ability {
  /** Average chance to use the best move (a move never opened counts at a guess). */
  accuracy: number;
  /** The weakest five moves' average chance. */
  weakest: number;
  /** ms per key, over all moves. */
  msPerKey: number;
  /** Shortest-path keys per minute on a 5-key path with a 1-key slip for each miss. */
  kpm: number;
}

/** Ability over the first moves of the ladder, which every player here opens: so rules that open moves faster do not look better only for that. */
export const CORE = LADDER.slice(0, 10);

export function ability(mem: ReadonlyMap<string, Memory>, l: Learner, day: number, moves: readonly string[] = CORE): Ability {
  const acc: number[] = [];
  const ms: number[] = [];
  for (const c of moves) {
    const m = mem.get(c);
    if (!m) {
      acc.push(l.find * 0.5);
      ms.push(l.key);
      continue;
    }
    acc.push(m.know * (0.4 + 0.6 * recall(m, day)));
    ms.push(l.keyBest + (l.key - l.keyBest) * (1 + m.uses) ** -0.35);
  }
  const a = acc.reduce((x, y) => x + y, 0) / acc.length;
  const t = ms.reduce((x, y) => x + y, 0) / ms.length;
  const think = l.think * 0.6;
  const kpm = (5 * 60_000) / (think + (5 + 2 * (1 - a)) * t);
  return { accuracy: a, weakest: [...acc].sort((x, y) => x - y).slice(0, 5).reduce((x, y) => x + y, 0) / 5, msPerKey: t, kpm };
}

export interface LearnReport {
  learner: string;
  policy: string;
  /** Ability at the end of each week, and a week after the last day with no practice. */
  weeks: Ability[];
  afterBreak: Ability;
  /** What the speed chart shows each played day: shortest-path keys per minute. */
  chart: { day: number; kpm: number }[];
  open: number;
  rounds: number;
}

const dateOf = (day: number) => new Date(Date.UTC(2027, 0, 4 + day)).toISOString().slice(0, 10);

/** `days` days of play by one learner under one policy. */
export function learnMonth(l: Learner, p: Policy, days = 28, seed = 1): LearnReport {
  const random = rng(seed);
  const pick = rng(seed * 7 + 3);
  let d = emptyEndless();
  const mem = new Map<string, Memory>();
  const weeks: Ability[] = [];
  const chart: LearnReport['chart'] = [];
  let rounds = 0;
  for (let day = 0; day < days; day++) {
    const date = dateOf(day);
    if (l.days.includes(day % 7)) {
      const later: { c: string; at: number }[] = [];
      let retried: string | null = null;
      for (let r = 0; r < l.rounds; r++) {
        const now = day + r / (24 * 60);
        const due = later.findIndex((x) => x.at <= r && openCommands(d).includes(x.c));
        const focus = due >= 0 ? later.splice(due, 1)[0]!.c : choose(d, p, pick, date);
        const open = openCommands(d);
        // Half the rounds need a second move on the way.
        const other = random() < 0.5 && open.length > 1 ? open[Math.floor(random() * open.length)]! : null;
        const uses = other && other !== focus ? [focus, other] : [focus];
        const length = 3 + Math.floor(random() * 4);
        let used = length;
        let ms = 0;
        let missed: string | null = null;
        // Hurrying: when speed is what the game asks for (mastery held back by speed), slips come more.
        const pushed = uses.some((c) => {
          const s = d.skills[c] ?? [];
          if (s.length < 3) return false;
          const e = s.reduce((a, x) => a + x.e, 0) / s.length;
          const t = s.reduce((a, x) => a + x.t, 0) / s.length;
          return e >= 0.9 && t > msTargetOf(d, c);
        });
        for (const c of uses) {
          let m = mem.get(c);
          if (!m) {
            m = { know: l.find, stability: l.memory, last: now, uses: 0 };
            mem.set(c, m);
          }
          const rec = recall(m, now);
          const chance = m.know * (0.4 + 0.6 * rec) * (pushed && l.hurry ? 1 - l.hurry : 1);
          const perKey = l.keyBest + (l.key - l.keyBest) * (1 + m.uses) ** -0.35;
          ms += (l.think / uses.length) * (0.6 + 0.4 * (1 - rec)) * (1 + 2 / (2 + m.uses)) / 1.5 + (perKey * length) / uses.length;
          if (random() < chance) {
            m.know += l.learn * (1 - m.know);
            // Spacing: a use after the memory faded grows it much more than one minutes later.
            m.stability *= 1 + l.memory * (0.15 + 2.5 * (1 - rec));
            m.uses++;
          } else {
            const extra = 1 + Math.floor(random() * 3);
            used += extra;
            ms += extra * perKey;
            missed ??= c;
            m.know += (l.learn / 2) * (1 - m.know);
            m.stability = Math.max(0.3, m.stability * 0.6);
          }
          m.last = now;
        }
        const round: Round = { text: ['x'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 1 }, best: Array(length).fill('l'), uses, focus };
        // No keys: the game then counts the round's efficiency and speed, as it does for every round.
        d = addRound(d, round, { used, ms }, date).data;
        rounds++;
        if (missed && p.retryAfter > 0 && missed !== retried) later.push({ c: missed, at: r + p.retryAfter });
        retried = missed && p.retryAfter > 0 ? missed : null;
      }
      chart.push({ day, kpm: logKpm(d.log[date]?.m) });
    }
    if (day % 7 === 6) weeks.push(ability(mem, l, day + 1));
  }
  return { learner: l.name, policy: p.name, weeks, afterBreak: ability(mem, l, days + 7), chart, open: d.open, rounds };
}

// Exported only so the sim's own choice can be checked against the game's.
export { choose as chooseForTest };
