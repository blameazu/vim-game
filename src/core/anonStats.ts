import type { KeyValueStore } from './storage';

/**
 * Anonymous level stats (stage 13). Only for players who said yes: each start,
 * finish and quit of a main level waits here until it can be sent. An event has
 * no account, no time and no keys pressed: just the level, the key count and the stars.
 */

export const STATS_KEY = 'vim-path-coach/stats-queue';
/** Offline for a long time: keep the newest events only. */
export const MAX_QUEUE = 300;

export type StatEvent =
  | { level: string; version: number; kind: 'start' | 'quit' }
  | { level: string; version: number; kind: 'finish'; keys: number; stars: number; hint: boolean };

function read(store: KeyValueStore | null): StatEvent[] {
  try {
    const v = JSON.parse(store?.getItem(STATS_KEY) ?? '[]');
    return Array.isArray(v) ? (v as StatEvent[]) : [];
  } catch {
    return [];
  }
}

function write(store: KeyValueStore | null, events: readonly StatEvent[]): void {
  try {
    store?.setItem(STATS_KEY, JSON.stringify(events.slice(-MAX_QUEUE)));
  } catch {
    // Stats are optional: a full or blocked storage just drops them.
  }
}

export function queueStat(store: KeyValueStore | null, e: StatEvent): void {
  write(store, [...read(store), e]);
}

export function queuedStats(store: KeyValueStore | null): StatEvent[] {
  return read(store);
}

/** After a send: drop the events that went up (newer ones may have arrived meanwhile). */
export function dropStats(store: KeyValueStore | null, sent: number): void {
  write(store, read(store).slice(sent));
}

/** Saying no (or turning stats off) forgets anything not sent yet. */
export function clearStats(store: KeyValueStore | null): void {
  try {
    store?.setItem(STATS_KEY, '[]');
  } catch {
    // Nothing to forget.
  }
}
