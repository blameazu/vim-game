import type { Key, LevelInfo } from './types';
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
export function bestPlays(save: SaveData, levels: readonly LevelInfo[]): ScorePlay[] {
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

/**
 * What is remembered for a play: taken by the server, or refused on a day. A refusal is asked again the next day,
 * because the server may only be older than the game: it knows new levels after its own update. (Entries from before
 * stage 43 say neither, so those plays go up once more; the server keeps the best anyway.)
 */
const taken = (p: ScorePlay) => `${p.version}:${p.keys.length}:ok`;
const refused = (p: ScorePlay, today: string) => `${p.version}:${p.keys.length}:no:${today}`;
/** Where the sent finished-levels list is kept, next to the plays (level ids never start with #). */
const DONE = '#done';

/** Every main level finished in any version: the same count as the home screen. */
export function finishedLevels(save: SaveData, levels: readonly LevelInfo[]): string[] {
  return levels.filter((l) => save.best[l.id]).map((l) => l.id);
}

/** True when this finished-levels list differs from the one last sent for this account. */
export function doneChanged(store: KeyValueStore | null, username: string, done: readonly string[]): boolean {
  return (readSent(store)[username] ?? {})[DONE] !== done.join(',');
}

/** Plays the server has not taken from this account yet (a new level, a new version, or fewer keys), without today's refusals. */
export function unsentPlays(store: KeyValueStore | null, username: string, plays: readonly ScorePlay[], today: string): ScorePlay[] {
  const mine = readSent(store)[username] ?? {};
  return plays.filter((p) => mine[p.level] !== taken(p) && mine[p.level] !== refused(p, today));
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

/** After an upload: `accepted` are the levels whose play the server took. */
export function markSent(store: KeyValueStore | null, username: string, plays: readonly ScorePlay[], accepted: ReadonlySet<string>, today: string, done?: readonly string[]): void {
  try {
    const all = readSent(store);
    const mine = { ...(all[username] ?? {}) };
    for (const p of plays) mine[p.level] = accepted.has(p.level) ? taken(p) : refused(p, today);
    // Daily shortest entries are only useful for two days.
    const old = `golf-${new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10)}`;
    for (const k of Object.keys(mine)) if (k.startsWith('golf-') && k < old) delete mine[k];
    if (done) mine[DONE] = done.join(',');
    store?.setItem(SENT_KEY, JSON.stringify({ ...all, [username]: mine }));
  } catch {
    // Sent again next time; the server keeps the best anyway.
  }
}
