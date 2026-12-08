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

/** Plays this account has not sent yet (a new level, a new version, or fewer keys). */
export function unsentPlays(store: KeyValueStore | null, username: string, plays: readonly ScorePlay[]): ScorePlay[] {
  const mine = readSent(store)[username] ?? {};
  return plays.filter((p) => mine[p.level] !== tag(p));
}

export function markSent(store: KeyValueStore | null, username: string, plays: readonly ScorePlay[]): void {
  try {
    const all = readSent(store);
    const mine = { ...(all[username] ?? {}) };
    for (const p of plays) mine[p.level] = tag(p);
    store?.setItem(SENT_KEY, JSON.stringify({ ...all, [username]: mine }));
  } catch {
    // Sent again next time; the server keeps the best anyway.
  }
}
