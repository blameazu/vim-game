import type { Key, PlayRecord } from './types';

export const SAVE_VERSION = 2;
export const STORAGE_KEY = 'vim-path-coach/save';
/** Keep the newest records only, so localStorage never fills up. */
export const MAX_RECORDS = 1000;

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

export interface SaveData {
  version: typeof SAVE_VERSION;
  records: PlayRecord[];
  best: Record<string, BestResult>;
  personalBest: Record<string, PersonalBest>;
}

export function emptySave(): SaveData {
  return { version: SAVE_VERSION, records: [], best: {}, personalBest: {} };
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
  };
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

/**
 * Turn any stored value into the current format. Each old version is upgraded
 * step by step. Unknown or broken data never throws: it becomes an empty save.
 *
 * v1 (stage 1): records without hintsUsed, no personalBest.
 * v2 (stage 2): hintsUsed on records, personalBest.
 */
export function migrate(raw: unknown): SaveData {
  const data = obj(raw);
  if (!data) return emptySave();
  const records = (Array.isArray(data.records) ? data.records : []).map(readRecord).filter((r): r is PlayRecord => !!r);
  switch (data.version) {
    case 1:
      return { version: SAVE_VERSION, records, best: readBest(data.best), personalBest: {} };
    case 2:
      return { version: SAVE_VERSION, records, best: readBest(data.best), personalBest: readPersonal(data.personalBest) };
    default:
      return emptySave();
  }
}

/** Parse an exported progress file. Returns null if it is not a valid save. */
export function parseExport(text: string): SaveData | null {
  try {
    const raw = JSON.parse(text) as unknown;
    const v = obj(raw)?.version;
    if (v !== 1 && v !== 2) return null;
    return migrate(raw);
  } catch {
    return null;
  }
}

export function exportSave(data: SaveData): string {
  return JSON.stringify(data, null, 1);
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

/** Returns false if the save could not be written (private mode, full storage...). */
export function writeSave(store: KeyValueStore | null, data: SaveData): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** Add a play record and update the best result. Pure: returns a new object. */
export function addRecord(data: SaveData, record: PlayRecord): SaveData {
  const records = [...data.records, record].slice(-MAX_RECORDS);
  const best = { ...data.best };
  if (record.completed) {
    const prev = best[record.levelId];
    const better =
      !prev ||
      prev.levelVersion !== record.levelVersion ||
      record.stars > prev.stars ||
      (record.stars === prev.stars && record.totalKeys < prev.keys);
    if (better) best[record.levelId] = { levelVersion: record.levelVersion, stars: record.stars, keys: record.totalKeys };
  }
  return { ...data, records, best };
}

export function setPersonalBest(data: SaveData, levelId: string, pb: PersonalBest): SaveData {
  return { ...data, personalBest: { ...data.personalBest, [levelId]: pb } };
}

/** Safe access to window.localStorage (it can throw when blocked). */
export function browserStore(): KeyValueStore | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    const probe = '__vim_path_coach_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
