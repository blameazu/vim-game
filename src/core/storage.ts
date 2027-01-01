import { freshOf } from './fresh';
import { isNewer } from './isNewer';
import type { DailyTier, Key, PlayMode, PlayRecord } from './types';

export const SAVE_VERSION = 4;
export const STORAGE_KEY = 'vim-path-coach/save';
/** Records kept: the newest, and the best finish of each level however old (see keepRecords). */
export const MAX_RECORDS = 1000;
/**
 * Keys kept over all records, about 1.3 MB. Without a limit a player with long plays reached the size
 * the server refuses within a year: sync stopped for good, and the browser's storage was nearly full.
 */
export const MAX_KEYS = 50_000;
/**
 * Keys kept of an attempt that was not finished. A key held down for minutes makes tens of thousands,
 * and the server takes no save past its size limit, so sync would stop for good.
 */
export const MAX_UNFINISHED_KEYS = 1000;

export interface BestResult {
  levelVersion: number;
  stars: number;
  keys: number;
}

/** A path the player found that is shorter than any path the game knew. */
export interface PersonalBest {
  levelVersion: number;
  keys: Key[];
}

/** Spaced-repetition state for one command (a Leitner box). */
export interface ReviewCard {
  /** 0 = new or just failed; higher boxes wait longer. */
  box: number;
  /** UTC date (YYYY-MM-DD) when the command should be practiced again. */
  due: string;
  /** When it was last practiced (ISO time). */
  last: string;
}

/**
 * Growth evidence (stage 4), kept apart from records so it survives when old
 * records are dropped: XP and mastery never go down.
 */
export interface Growth {
  /** "YYYY-MM-DD|tier" for each daily puzzle finished (15 XP each). */
  dailies: string[];
  /** "command|YYYY-MM-DD" for each review card moved up, at most once a day per card (10 XP each). */
  reviews: string[];
  /** Per command, "levelId|YYYY-MM-DD" for each good use: one per level per day. */
  uses: Record<string, string[]>;
  /** Achievement ids, in the order they were earned (stage 5; missing in early v4 saves). */
  achieved: string[];
  /** "YYYY-Www|questId" for each weekly quest done (stage 5). */
  quests: string[];
  /** This week's quests, chosen when the week is first seen, so they do not change mid-week. */
  week?: QuestWeek;
  /** Kata rounds finished per UTC date, counted up to the daily XP limit. */
  kata: Record<string, number>;
}

export interface Quest {
  /** "levels", "daily:3", "stars", "skill:f", "under". */
  id: string;
  target: number;
}

export interface QuestWeek {
  /** ISO week, "2026-W50". */
  id: string;
  quests: Quest[];
}

export const emptyGrowth = (): Growth => ({ dailies: [], reviews: [], uses: {}, achieved: [], quests: [], kata: {} });

export interface SaveData {
  version: typeof SAVE_VERSION;
  records: PlayRecord[];
  best: Record<string, BestResult>;
  personalBest: Record<string, PersonalBest>;
  review: Record<string, ReviewCard>;
  growth: Growth;
  /** The last time the player reset their progress: merging drops anything older (see merge.ts). */
  reset?: Reset;
  /** The chapter the player chose to start from. The latest choice counts. */
  start?: Start;
}

export interface Start {
  chapter: number;
  /** ISO time. */
  at: string;
}

export interface Reset {
  /** ISO time. */
  at: string;
  /** The account signed in at that moment ('' for none): a reset never reaches into another account. */
  by: string;
}

export function emptySave(): SaveData {
  return { version: SAVE_VERSION, records: [], best: {}, personalBest: {}, review: {}, growth: emptyGrowth() };
}

/** Minimal Storage interface so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' ? (x as Record<string, unknown>) : null);

function readRecord(x: unknown): PlayRecord | null {
  const r = obj(x);
  if (
    !r ||
    typeof r.levelId !== 'string' ||
    typeof r.levelVersion !== 'number' ||
    typeof r.totalKeys !== 'number' ||
    typeof r.stars !== 'number' ||
    typeof r.completed !== 'boolean' ||
    !Array.isArray(r.keys)
  )
    return null;
  return {
    levelId: r.levelId,
    levelVersion: r.levelVersion,
    startedAt: typeof r.startedAt === 'string' ? r.startedAt : '',
    keys: r.keys.filter((k): k is { key: string; t: number } => !!obj(k) && typeof obj(k)!.key === 'string' && typeof obj(k)!.t === 'number'),
    totalKeys: r.totalKeys,
    stars: r.stars,
    completed: r.completed,
    hintsUsed: typeof r.hintsUsed === 'number' ? r.hintsUsed : 0,
    ...(readMode(r.mode) ? { mode: readMode(r.mode)! } : {}),
  };
}

/** As written by `toISOString`, so that times compare as text. */
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function readReset(x: unknown): { reset?: Reset } {
  const r = obj(x);
  return r && typeof r.at === 'string' && ISO.test(r.at) && typeof r.by === 'string' ? { reset: { at: r.at, by: r.by } } : {};
}

function readStart(x: unknown): { start?: Start } {
  const s = obj(x);
  return s && Number.isInteger(s.chapter) && typeof s.at === 'string' && ISO.test(s.at) ? { start: { chapter: s.chapter as number, at: s.at } } : {};
}

function readMode(x: unknown): PlayMode | null {
  const m = obj(x);
  if (!m) return null;
  if (m.kind === 'daily' && typeof m.date === 'string' && DATE.test(m.date) && (m.tier === 'beginner' || m.tier === 'advanced'))
    return { kind: 'daily', date: m.date, tier: m.tier as DailyTier };
  if (m.kind === 'review' && typeof m.command === 'string') return { kind: 'review', command: m.command, ...(m.blind === true ? { blind: true } : {}) };
  if (m.kind === 'task') return { kind: 'task' };
  if (m.kind === 'kata' && typeof m.set === 'string') return { kind: 'kata', set: m.set };
  if (m.kind === 'golf' && typeof m.date === 'string' && DATE.test(m.date)) return { kind: 'golf', date: m.date };
  return null;
}

function readReview(x: unknown): Record<string, ReviewCard> {
  const out: Record<string, ReviewCard> = {};
  for (const [cmd, c] of Object.entries(obj(x) ?? {})) {
    const v = obj(c);
    if (v && typeof v.box === 'number' && typeof v.due === 'string' && DATE.test(v.due) && typeof v.last === 'string') {
      out[cmd] = { box: Math.max(0, Math.min(4, Math.floor(v.box))), due: v.due, last: v.last };
    }
  }
  return out;
}

function readBest(x: unknown): Record<string, BestResult> {
  const out: Record<string, BestResult> = {};
  for (const [id, b] of Object.entries(obj(x) ?? {})) {
    const v = obj(b);
    if (v && typeof v.stars === 'number' && typeof v.keys === 'number' && typeof v.levelVersion === 'number') {
      out[id] = { stars: v.stars, keys: v.keys, levelVersion: v.levelVersion };
    }
  }
  return out;
}

function readPersonal(x: unknown): Record<string, PersonalBest> {
  const out: Record<string, PersonalBest> = {};
  for (const [id, b] of Object.entries(obj(x) ?? {})) {
    const v = obj(b);
    if (v && typeof v.levelVersion === 'number' && Array.isArray(v.keys) && v.keys.every((k) => typeof k === 'string')) {
      out[id] = { levelVersion: v.levelVersion, keys: v.keys as Key[] };
    }
  }
  return out;
}

const strings = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === 'string'))] : []);

function readGrowth(x: unknown): Growth {
  const g = obj(x);
  if (!g) return emptyGrowth();
  const uses: Record<string, string[]> = {};
  for (const [cmd, list] of Object.entries(obj(g.uses) ?? {})) {
    const l = strings(list);
    if (l.length) uses[cmd] = l;
  }
  const kata: Record<string, number> = {};
  for (const [date, n] of Object.entries(obj(g.kata) ?? {})) if (DATE.test(date) && typeof n === 'number' && n > 0) kata[date] = Math.floor(n);
  const out: Growth = { dailies: strings(g.dailies), reviews: strings(g.reviews), uses, achieved: strings(g.achieved), quests: strings(g.quests), kata };
  const w = obj(g.week);
  if (w && typeof w.id === 'string' && Array.isArray(w.quests)) {
    const quests = w.quests
      .map(obj)
      .filter((q): q is Record<string, unknown> => !!q && typeof q.id === 'string' && typeof q.target === 'number' && q.target > 0)
      .map((q) => ({ id: q.id as string, target: Math.floor(q.target as number) }));
    if (quests.length) out.week = { id: w.id, quests };
  }
  return out;
}

/** Kata rounds, daily shortest puzzles and second texts for reviews keep no best result: they are not levels of the path. */
export const countsAsBest = (r: PlayRecord) => r.completed && !freshOf(r.levelId) && r.mode?.kind !== 'kata' && r.mode?.kind !== 'golf';
const resultOf = (r: PlayRecord): BestResult => ({ levelVersion: r.levelVersion, stars: r.stars, keys: r.totalKeys });

/**
 * The best results, no worse than the plays that are still there. Versions before stage 91 put a play of an older
 * level version in place of a better result: that happens when a release is taken back. Adds no results of its own.
 */
function withRecords(best: Record<string, BestResult>, records: readonly PlayRecord[]): Record<string, BestResult> {
  for (const r of records) if (countsAsBest(r) && best[r.levelId]) best[r.levelId] = betterBest(best[r.levelId]!, resultOf(r));
  return best;
}

/**
 * Turn any stored value into the current format. Each old version is upgraded
 * step by step. Unknown or broken data never throws: it becomes an empty save.
 *
 * v1 (stage 1): records without hintsUsed, no personalBest.
 * v2 (stage 2): hintsUsed on records, personalBest.
 * v3 (stage 3): mode on records (daily, review, task), review cards.
 * v4 (stage 4): growth evidence. Older saves start empty and are filled from their records.
 *
 * A number above that comes from a newer game that was taken back (docs/going-back.md). What this one
 * understands is read: an empty save would be written over the player's progress.
 */
export function migrate(raw: unknown): SaveData {
  const data = obj(raw);
  if (!data) return emptySave();
  const records = keepRecords((Array.isArray(data.records) ? data.records : []).map(readRecord).filter((r): r is PlayRecord => !!r));
  switch (isNewer(data.version, SAVE_VERSION) ? SAVE_VERSION : data.version) {
    case 1:
      return { version: SAVE_VERSION, records, best: readBest(data.best), personalBest: {}, review: {}, growth: emptyGrowth() };
    case 2:
      return { version: SAVE_VERSION, records, best: readBest(data.best), personalBest: readPersonal(data.personalBest), review: {}, growth: emptyGrowth() };
    case 3:
    case 4:
      return {
        version: SAVE_VERSION,
        records,
        best: withRecords(readBest(data.best), records),
        personalBest: readPersonal(data.personalBest),
        review: readReview(data.review),
        growth: data.version === 3 ? emptyGrowth() : readGrowth(data.growth),
        ...readReset(data.reset),
        ...readStart(data.start),
      };
    default:
      return emptySave();
  }
}

export function loadSave(store: KeyValueStore | null): SaveData {
  if (!store) return emptySave();
  try {
    const text = store.getItem(STORAGE_KEY);
    if (!text) return emptySave();
    return migrate(JSON.parse(text));
  } catch {
    return emptySave();
  }
}

/**
 * Returns false if the save could not be written (private mode, full storage...). Other pages on the same
 * address share the storage: when there is no room for everything, old plays go first, never the stars.
 */
export function writeSave(store: KeyValueStore | null, data: SaveData): boolean {
  if (!store) return false;
  for (let keep = data.records.length; ; keep = Math.floor(keep / 2)) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(keep < data.records.length ? { ...data, records: data.records.slice(data.records.length - keep) } : data));
      return true;
    } catch {
      // Try again with less.
      if (keep === 0) return false;
    }
  }
}

/**
 * Drop the oldest records past the limits. The best finish of each level stays however old it is:
 * the ghost races it, and the leaderboard gets it when the player makes an account later.
 * Daily shortest puzzles and kata rounds are one-offs, so theirs may go.
 */
export function keepRecords(records: readonly PlayRecord[]): PlayRecord[] {
  const keysOf = (rs: Iterable<PlayRecord>) => [...rs].reduce((n, r) => n + r.keys.length, 0);
  if (records.length <= MAX_RECORDS && keysOf(records) <= MAX_KEYS) return [...records];
  const best = new Map<string, PlayRecord>();
  for (const r of records) {
    if (!r.completed || r.mode?.kind === 'kata' || r.mode?.kind === 'golf' || r.keys.length > MAX_UNFINISHED_KEYS) continue;
    // Apart from the plays of the level list: only those go to the leaderboard.
    const id = `${r.levelId}|${r.mode ? 'extra' : 'main'}`;
    const cur = best.get(id);
    if (!cur || r.levelVersion > cur.levelVersion || (r.levelVersion === cur.levelVersion && r.totalKeys < cur.totalKeys)) best.set(id, r);
  }
  const kept = new Set(best.values());
  let keys = keysOf(kept);
  for (let i = records.length - 1; i >= 0 && kept.size < MAX_RECORDS; i--) {
    const r = records[i]!;
    if (kept.has(r)) continue;
    keys += r.keys.length;
    // The play just made always stays, however long it was.
    if (keys > MAX_KEYS && i < records.length - 1) break;
    kept.add(r);
  }
  return records.filter((r) => kept.has(r));
}

/**
 * Two results of one level as one. Stars once earned stay, also when the level is changed later;
 * the key count is the lowest one on the newest version, as keys of different versions can't be compared.
 */
export function betterBest(x: BestResult, y: BestResult): BestResult {
  const stars = x.stars > y.stars ? x.stars : y.stars;
  const base = x.levelVersion !== y.levelVersion ? (x.levelVersion > y.levelVersion ? x : y) : x.keys <= y.keys ? x : y;
  return base.stars === stars ? base : { ...base, stars };
}

/** Add a play record and update the best result. Pure: returns a new object. */
export function addRecord(data: SaveData, record: PlayRecord): SaveData {
  const kept = record.completed || record.keys.length <= MAX_UNFINISHED_KEYS ? record : { ...record, keys: record.keys.slice(0, MAX_UNFINISHED_KEYS) };
  const records = keepRecords([...data.records, kept]);
  const best = { ...data.best };
  if (countsAsBest(record)) {
    const prev = best[record.levelId];
    const now = resultOf(record);
    best[record.levelId] = prev ? betterBest(prev, now) : now;
  }
  return { ...data, records, best };
}

export function setReviewCard(data: SaveData, command: string, card: ReviewCard): SaveData {
  return { ...data, review: { ...data.review, [command]: card } };
}

export function setPersonalBest(data: SaveData, levelId: string, pb: PersonalBest): SaveData {
  return { ...data, personalBest: { ...data.personalBest, [levelId]: pb } };
}

/**
 * Safe access to window.localStorage (it can throw when blocked). A full storage still counts:
 * it takes nothing new, but the progress in it must be read, or the player would seem to have lost it all.
 */
export function browserStore(): KeyValueStore | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    s.getItem(STORAGE_KEY);
    return s;
  } catch {
    return null;
  }
}

/** Whether the store takes anything new right now. */
export function canWrite(store: KeyValueStore | null): boolean {
  const probe = '__vim_path_coach_probe__';
  try {
    if (!store) return false;
    store.setItem(probe, '1');
    (store as Partial<Storage>).removeItem?.(probe);
    return true;
  } catch {
    return false;
  }
}
