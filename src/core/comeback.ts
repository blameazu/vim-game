import type { LevelInfo } from './types';
import type { SaveData } from './storage';
import { dayNumber } from './daily';
import { neverUsed } from './review';

/** Someone who was away this many days gets a warm-up before new levels. */
export const COMEBACK_DAYS = 5;

/**
 * Days since the player was last here before today, or null when they never were. Plays of today do not
 * count, so the reviews stay for the whole day they come back. `otherDays` are dates (YYYY-MM-DD) with
 * play that leaves no record: endless practice.
 */
export function daysAway(save: SaveData, today: string, otherDays: readonly string[] = []): number | null {
  let last = '';
  for (const date of [...save.records.map((r) => r.startedAt.slice(0, 10)), ...otherDays]) if (date < today && date > last) last = date;
  return last ? dayNumber(today) - dayNumber(last) : null;
}

/** Two levels of the path finished today: this player is back in, and the welcome and the warm-up would only be in the way. */
export function settledIn(levels: readonly LevelInfo[], save: SaveData, today: string): boolean {
  const main = new Set(levels.map((l) => l.id));
  return new Set(save.records.filter((r) => r.completed && !r.mode && r.startedAt.slice(0, 10) === today && main.has(r.levelId)).map((r) => r.levelId)).size >= 2;
}

/** The last commands the player learned, oldest first, without those they got through without. */
export function lastLearned(levels: readonly LevelInfo[], save: SaveData, max = 3): string[] {
  const all = levels.filter((l) => save.best[l.id]).flatMap((l) => l.newCommands.map((c) => c.keys));
  const skipped = neverUsed(save, levels);
  return [...new Set(all)].filter((c) => !skipped(c)).slice(-max);
}
