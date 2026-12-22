import type { Key, Level } from './types';
import type { KeyValueStore, SaveData } from './storage';

/**
 * Plays to send to the leaderboard: the best finished play of each main
 * level (current version), from the play records. What was sent is remembered
 * per account, so each play goes up once.
 */

export interface ScorePlay {
  level: string;
  version: number;
  keys: Key[];
}

export const SENT_KEY = 'vim-path-coach/scores-sent';

/**
 * Plays per upload. The server looks each one up in its database, and the free plan allows
 * 50 lookups per request: a first upload of many levels at once failed every time.
 */
export const PLAYS_PER_UPLOAD = 20;

/** The fewest-keys finished play of each main level, current version only. Main-path plays only (no daily or review mode). */
export function bestPlays(save: SaveData, levels: readonly Level[]): ScorePlay[] {
  const byId = new Map(levels.map((l) => [l.id, l]));
  const best = new Map<string, ScorePlay>();
  for (const r of save.records) {
    const level = byId.get(r.levelId);
    if (!level || !r.completed || r.mode || r.levelVersion !== level.version) continue;
    const cur = best.get(r.levelId);
    if (!cur || r.keys.length < cur.keys.length) best.set(r.levelId, { level: r.levelId, version: r.levelVersion, keys: r.keys.map((k) => k.key) });
  }
  return levels.flatMap((l) => {
    const p = best.get(l.id);
    return p ? [p] : [];
  });
}

/** The fewest-keys finish of the daily shortest on each of these dates (the server takes today and yesterday). */
export function golfPlays(save: SaveData, dates: readonly string[]): ScorePlay[] {
  const best = new Map<string, ScorePlay>();
  for (const r of save.records) {
    if (!r.completed || r.mode?.kind !== 'golf' || !dates.includes(r.mode.date)) continue;
    const cur = best.get(r.levelId);
    if (!cur || r.keys.length < cur.keys.length) best.set(r.levelId, { level: r.levelId, version: r.levelVersion, keys: r.keys.map((k) => k.key) });
  }
  return [...best.values()];
}

type Sent = Record<string, Record<string, string>>;

function readSent(store: KeyValueStore | null): Sent {
  try {
    const v = JSON.parse(store?.getItem(SENT_KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Sent) : {};
  } catch {
    return {};
  }
}

const tag = (p: ScorePlay) => `${p.version}:${p.keys.length}`;
/** Where the sent finished-levels list is kept, next to the plays (level ids never start with #). */
const DONE = '#done';

/** Every main level finished in any version: the same count as the home screen. */
export function finishedLevels(save: SaveData, levels: readonly Level[]): string[] {
  return levels.filter((l) => save.best[l.id]).map((l) => l.id);
}

/** True when this finished-levels list differs from the one last sent for this account. */
export function doneChanged(store: KeyValueStore | null, username: string, done: readonly string[]): boolean {
  return (readSent(store)[username] ?? {})[DONE] !== done.join(',');
}

/** Plays this account has not sent yet (a new level, a new version, or fewer keys). */
export function unsentPlays(store: KeyValueStore | null, username: string, plays: readonly ScorePlay[]): ScorePlay[] {
  const mine = readSent(store)[username] ?? {};
  return plays.filter((p) => mine[p.level] !== tag(p));
}

/** A new or deleted account has nothing on the server, even if an earlier account had the same name. */
export function forgetSent(store: KeyValueStore | null, username: string): void {
  try {
    const { [username]: _gone, ...rest } = readSent(store);
    store?.setItem(SENT_KEY, JSON.stringify(rest));
  } catch {
    // Without storage nothing was remembered either.
  }
}

export function markSent(store: KeyValueStore | null, username: string, plays: readonly ScorePlay[], done?: readonly string[]): void {
  try {
    const all = readSent(store);
    const mine = { ...(all[username] ?? {}) };
    for (const p of plays) mine[p.level] = tag(p);
    // Daily shortest entries are only useful for two days.
    const old = `golf-${new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10)}`;
    for (const k of Object.keys(mine)) if (k.startsWith('golf-') && k < old) delete mine[k];
    if (done) mine[DONE] = done.join(',');
    store?.setItem(SENT_KEY, JSON.stringify({ ...all, [username]: mine }));
  } catch {
    // Sent again next time; the server keeps the best anyway.
  }
}
