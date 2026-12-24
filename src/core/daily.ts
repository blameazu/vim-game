import type { DailyTier, LevelInfo, PlayRecord } from './types';
import type { SaveData } from './storage';
import { keysForStars } from './scoring';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A date that exists (not 2026-02-31). */
export function isDate(s: string): boolean {
  const time = DATE.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN;
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === s;
}

/** UTC calendar date as YYYY-MM-DD. Everyone on the same UTC day gets the same puzzles. */
export function utcDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Days since 1970-01-01 (UTC) for a YYYY-MM-DD date. */
export function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** A fixed shuffle (seeded), so the order looks mixed but never changes. */
function shuffled(n: number, seed: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

const SEEDS: Record<DailyTier, number> = { beginner: 20261207, advanced: 7121026 };

/** One item a day from a pool, walked in a fixed shuffled order: an item repeats only after the whole pool. */
export function pickForDay<T>(pool: readonly T[], seed: number, date: string): T {
  const order = shuffled(pool.length, seed);
  const day = dayNumber(date);
  return pool[order[((day % pool.length) + pool.length) % pool.length]!]!;
}

/**
 * The puzzle for a tier on a UTC date. The pool is walked in a fixed shuffled
 * order, one puzzle per day, so a puzzle repeats only after the whole pool.
 */
export function dailyPuzzle<T>(pool: readonly T[], tier: DailyTier, date: string): T {
  return pickForDay(pool, SEEDS[tier], date);
}

/** The best finished play of a daily puzzle on that date, if any. */
export function dailyResult(save: SaveData, date: string, tier: DailyTier): PlayRecord | null {
  let best: PlayRecord | null = null;
  for (const r of save.records) {
    if (!r.completed || r.mode?.kind !== 'daily' || r.mode.date !== date || r.mode.tier !== tier) continue;
    if (!best || r.stars > best.stars || (r.stars === best.stars && r.totalKeys < best.totalKeys)) best = r;
  }
  return best;
}

/** True when a daily record was played on the puzzle's own UTC day (not a replay). */
export function playedOnDay(r: PlayRecord): boolean {
  return r.mode?.kind === 'daily' && utcDate(new Date(r.startedAt)) === r.mode.date;
}

/** Dates on which at least one daily puzzle of that day was finished on that day. */
function onDayDates(save: SaveData): Set<string> {
  const dates = new Set<string>();
  for (const r of save.records) {
    if (r.completed && r.mode?.kind === 'daily' && playedOnDay(r)) dates.add(r.mode.date);
  }
  return dates;
}

/**
 * Positive-only daily counts: days done in the last 7 (including today), and
 * the current run of days in a row (ending today, or yesterday if today is not
 * done yet). Replays do not count, so a run cannot be filled in afterwards.
 */
export function dailyCounts(save: SaveData, today: string): { week: number; run: number } {
  const dates = onDayDates(save);
  let week = 0;
  for (let i = 0; i < 7; i++) if (dates.has(addDays(today, -i))) week++;
  let day = dates.has(today) ? today : addDays(today, -1);
  let run = 0;
  while (dates.has(day)) {
    run++;
    day = addDays(day, -1);
  }
  return { week, run };
}

/** How many past days can be replayed (not counting today). */
export const REPLAY_DAYS = 6;

/** The past dates that can be replayed, newest first. */
export function replayDates(today: string): string[] {
  return Array.from({ length: REPLAY_DAYS }, (_, i) => addDays(today, -(i + 1)));
}

/**
 * Plain text to share a daily result: date, tier, stars and keys, and the game
 * address. It never contains the keys pressed, so it does not give away the answer.
 */
export function shareText(opts: { date: string; tier: DailyTier; record: PlayRecord; level: LevelInfo; url: string }): string {
  const { date, tier, record, level, url } = opts;
  const stars = '★'.repeat(record.stars) + '☆'.repeat(3 - record.stars);
  const target = keysForStars(3, level.recommended.keys.length);
  const hint = record.hintsUsed > 0 ? ' (hint used)' : '';
  const replay = playedOnDay(record) ? '' : ' · replay';
  return [
    `Vim Path Coach daily ${date} (${tier})${replay}`,
    `${stars} ${record.totalKeys} keys${hint} · 3 stars at ${target} or fewer`,
    url,
  ].join('\n');
}

/** The address of a daily set of endless practice, relative to the site, with a speed to race. */
/**
 * Which rounds a date's daily set has: raised whenever the rounds change (stage 101: 1 to 2). A friend's speed
 * from a link made with other rounds is not compared; the link still opens that date's set.
 */
export const DAILY_SET_VERSION = 2;
export const dailyPath = (date: string, vs?: number) => `endless/daily?date=${date}${vs ? `&vs=${vs}&s=${DAILY_SET_VERSION}` : ''}`;
