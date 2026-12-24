import type { BestResult } from './storage';
import type { PlayRecord } from './types';

/**
 * How the game answers a finish (stage 107). What was rare or hard gets more, what the player has done before gets
 * less and passes sooner. Kept away from core/feel, which the home screen must not load.
 */
export interface Answer {
  /** It worked at last: these stars, after several tries that did not get them. */
  atLast: boolean;
  /** Nothing new: this level was finished before with the same stars or more, in as few keys. */
  again: boolean;
}

/** Tries without these stars before a finish counts as "at last". */
export const TRIES = 3;

/** `best` and `records` as they were before this play. */
export function answerOf(record: PlayRecord, best: BestResult | undefined, records: readonly PlayRecord[]): Answer {
  const had = best && best.levelVersion === record.levelVersion ? best : undefined;
  if (had && had.stars >= record.stars) return { atLast: false, again: had.keys <= record.totalKeys };
  const here = records.filter((r) => r.levelId === record.levelId && r.levelVersion === record.levelVersion);
  // The tries since the stars last went up. A restart after a key or two is not one.
  const from = had ? here.findIndex((r) => r.completed && r.stars >= had.stars) + 1 : 0;
  const tries = here.slice(from).filter((r) => r.completed || r.keys.length * 2 >= record.keys.length);
  return { atLast: tries.length >= TRIES, again: false };
}

/** Several tries and no finish yet: help is offered from the start of the next one. */
export const strugglesWith = (levelId: string, best: BestResult | undefined, records: readonly PlayRecord[]): boolean =>
  !best && records.filter((r) => r.levelId === levelId).length >= TRIES;

/** The middle time between two keys, in ms: the pace of a run, whatever one long thought in it took. */
export function paceOf(record: PlayRecord): number {
  const gaps = record.keys.slice(1).map((k, i) => k.t - record.keys[i]!.t).sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)] ?? 400;
}
