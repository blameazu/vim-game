import type { PlayRecord } from './types';
import type { SaveData } from './storage';

/** Today's daily shortest so far: the fewest-keys finish and how many finishes. */
export function golfResult(save: SaveData, date: string): { best: PlayRecord | null; tries: number } {
  let best: PlayRecord | null = null;
  let tries = 0;
  for (const r of save.records) {
    if (!r.completed || r.mode?.kind !== 'golf' || r.mode.date !== date) continue;
    tries++;
    if (!best || r.totalKeys < best.totalKeys) best = r;
  }
  return { best, tries };
}

/** Share text: date, keys, the shortest and the number of tries. Never the keys pressed. */
export function golfShareText(opts: { date: string; keys: number; shortest: number; tries: number; url: string }): string {
  const { date, keys, shortest, tries, url } = opts;
  const mark = keys <= shortest ? '✓ shortest' : `+${keys - shortest}`;
  return [`Vim Path Coach daily shortest ${date}`, `${keys} keys (${mark}, shortest ${shortest}) · ${tries} ${tries === 1 ? 'try' : 'tries'}`, url].join('\n');
}
