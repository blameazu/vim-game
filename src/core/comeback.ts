import type { Level } from './types';
import type { SaveData } from './storage';
import { dayNumber } from './daily';

/** Someone who was away this many days gets a warm-up before new levels. */
export const COMEBACK_DAYS = 5;

/**
 * Days since the player was last here before today, or null when they never were. Plays of today do not
 * count, so the welcome stays for the whole day they come back. `otherDays` are dates (YYYY-MM-DD) with
 * play that leaves no record: endless practice.
 */
export function daysAway(save: SaveData, today: string, otherDays: readonly string[] = []): number | null {
  let last = '';
  for (const date of [...save.records.map((r) => r.startedAt.slice(0, 10)), ...otherDays]) if (date < today && date > last) last = date;
  return last ? dayNumber(today) - dayNumber(last) : null;
}

/** The last commands the player learned, oldest first. */
export function lastLearned(levels: readonly Level[], save: SaveData, max = 3): string[] {
  const all = levels.filter((l) => save.best[l.id]).flatMap((l) => l.newCommands.map((c) => c.keys));
  return [...new Set(all)].slice(-max);
}
