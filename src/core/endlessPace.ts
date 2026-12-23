/**
 * Where a player loses time in endless practice (stage 70): looking before the
 * first key, stopping in the middle of a path, or the keys themselves. Worked out
 * from when each key was pressed, kept only in memory for the set (never stored
 * or sent), and turned into one piece of advice at the end of a set.
 */
import type { Track } from './endlessData';

/** One round's time, split three ways (ms). */
export interface RoundTiming {
  /** From the round appearing to the first key. */
  think: number;
  /** Gaps between keys longer than PAUSE_MS. */
  pauses: number[];
  /** Every other gap between keys. */
  gaps: number[];
}

export type PaceKind = 'think' | 'pause' | 'keys';

export interface PaceTip {
  kind: PaceKind;
  /** The typical number behind it: think time, pause length, or time per key (ms). */
  ms: number;
  /** How much of the set's time it could save, 0 to 1. */
  share: number;
}

/** A gap between keys longer than this is a pause, not typing. */
export const PAUSE_MS = 900;
/** Time before the first key that needs no advice (edit rounds have more to read). */
export const THINK_OK: Record<Track, number> = { move: 1000, edit: 1500 };
/** A key every this many ms needs no advice. */
export const KEY_OK = 220;
/** Fewer timed rounds than this in a set: no advice. */
export const MIN_TIMED = 12;
/** The leading cause must be at least this share of the set's time... */
export const MIN_SHARE = 0.15;
/** ...and this many times the next one, or the advice could be wrong: none then. */
export const LEAD = 1.3;
/** A set less efficient than this gets advice on keys, not speed. */
export const ACCURACY_FIRST = 85;
/** One look away from the page must not decide the advice. */
const CAP = 6000;

/** One round, from when each counted key was pressed (ms since the round appeared). */
export function timingOf(times: readonly number[]): RoundTiming | null {
  if (times.length === 0) return null;
  const think = Math.min(CAP, Math.max(0, times[0]!));
  const pauses: number[] = [];
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i++) {
    const g = Math.min(CAP, Math.max(0, times[i]! - times[i - 1]!));
    (g > PAUSE_MS ? pauses : gaps).push(g);
  }
  return { think, pauses, gaps };
}

export const median = (xs: readonly number[]) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** The time each cause costs over a set, beyond what needs no advice. */
export function paceCosts(rounds: readonly RoundTiming[], track: Track): { total: number; costs: Record<PaceKind, number> } {
  let total = 0;
  const costs: Record<PaceKind, number> = { think: 0, pause: 0, keys: 0 };
  for (const r of rounds) {
    total += r.think + r.pauses.reduce((a, b) => a + b, 0) + r.gaps.reduce((a, b) => a + b, 0);
    costs.think += Math.max(0, r.think - THINK_OK[track]);
    for (const p of r.pauses) costs.pause += p - KEY_OK;
    for (const g of r.gaps) costs.keys += Math.max(0, g - KEY_OK);
  }
  return { total, costs };
}

/**
 * The one thing most worth working on for speed, or null: too few rounds, nothing
 * costs much, or two causes are too close to tell apart.
 */
export function paceTip(rounds: readonly RoundTiming[], track: Track): PaceTip | null {
  if (rounds.length < MIN_TIMED) return null;
  const { total, costs } = paceCosts(rounds, track);
  if (total <= 0) return null;
  const order = (Object.entries(costs) as [PaceKind, number][]).sort((a, b) => b[1] - a[1]);
  const [kind, cost] = order[0]!;
  const second = order[1]![1];
  if (cost / total < MIN_SHARE || cost < second * LEAD) return null;
  const ms = kind === 'think' ? median(rounds.map((r) => r.think)) : kind === 'pause' ? median(rounds.flatMap((r) => r.pauses)) : median(rounds.flatMap((r) => r.gaps));
  return { kind, ms: Math.round(ms), share: cost / total };
}

/** What a set ends with: its weakest move when keys were wasted, else where the time goes (or nothing). */
export type SetAdvice = { kind: 'weakest'; command: string } | PaceTip | null;

export function setAdvice(accuracy: number, weakest: string | null, rounds: readonly RoundTiming[], track: Track): SetAdvice {
  if (accuracy < ACCURACY_FIRST) return weakest ? { kind: 'weakest', command: weakest } : null;
  return paceTip(rounds, track) ?? (weakest ? { kind: 'weakest', command: weakest } : null);
}

/** The number a practice round reports, to compare with the set's (ms). */
export function measure(kind: PaceKind, r: RoundTiming): number | null {
  if (kind === 'think') return r.think;
  if (kind === 'pause') return r.gaps.length + r.pauses.length === 0 ? null : Math.max(0, ...r.pauses, ...r.gaps);
  return r.gaps.length === 0 ? null : median(r.gaps);
}

/** Practice rounds after a tip. */
export const PRACTICE_ROUNDS = 2;
