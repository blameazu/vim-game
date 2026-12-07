import type { DailyTier, Level, PlayRecord } from './types';
import type { SaveData } from './storage';
import { keysForStars } from './scoring';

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

/**
 * The puzzle for a tier on a UTC date. The pool is walked in a fixed shuffled
 * order, one puzzle per day, so a puzzle repeats only after the whole pool.
 */
export function dailyPuzzle<T>(pool: readonly T[], tier: DailyTier, date: string): T {
  const order = shuffled(pool.length, SEEDS[tier]);
  const day = dayNumber(date);
  return pool[order[((day % pool.length) + pool.length) % pool.length]!]!;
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

/**
 * Plain text to share a daily result: date, tier, stars and keys, and the game
 * address. It never contains the keys pressed, so it does not give away the answer.
 */
export function shareText(opts: { date: string; tier: DailyTier; record: PlayRecord; level: Level; url: string }): string {
  const { date, tier, record, level, url } = opts;
  const stars = '★'.repeat(record.stars) + '☆'.repeat(3 - record.stars);
  const target = keysForStars(3, level.recommended.keys.length);
  const hint = record.hintsUsed > 0 ? ' (hint used)' : '';
  return [
    `Vim Path Coach daily ${date} (${tier})`,
    `${stars} ${record.totalKeys} keys${hint} · 3 stars at ${target} or fewer`,
    url,
  ].join('\n');
}
