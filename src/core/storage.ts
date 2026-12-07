import type { PlayRecord } from './types';

export const SAVE_VERSION = 1;
export const STORAGE_KEY = 'vim-path-coach/save';
/** Keep the newest records only, so localStorage never fills up. */
export const MAX_RECORDS = 1000;

export interface BestResult {
  levelVersion: number;
  stars: number;
  keys: number;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  records: PlayRecord[];
  best: Record<string, BestResult>;
}

export function emptySave(): SaveData {
  return { version: SAVE_VERSION, records: [], best: {} };
}

/** Minimal Storage interface so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isRecord(x: unknown): x is PlayRecord {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.levelId === 'string' &&
    typeof r.levelVersion === 'number' &&
    typeof r.totalKeys === 'number' &&
    typeof r.stars === 'number' &&
    typeof r.completed === 'boolean' &&
    Array.isArray(r.keys)
  );
}

/**
 * Turn any stored value into the current format.
 * Add a case here for each future version (v1 -> v2 -> ...). Unknown or broken
 * data never throws: it becomes an empty save.
 */
export function migrate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return emptySave();
  const data = raw as Record<string, unknown>;
  switch (data.version) {
    case 1: {
      const records = Array.isArray(data.records) ? data.records.filter(isRecord) : [];
      const best: Record<string, BestResult> = {};
      if (data.best && typeof data.best === 'object') {
        for (const [id, b] of Object.entries(data.best as Record<string, unknown>)) {
          const v = b as Partial<BestResult> | null;
          if (v && typeof v.stars === 'number' && typeof v.keys === 'number' && typeof v.levelVersion === 'number') {
            best[id] = { stars: v.stars, keys: v.keys, levelVersion: v.levelVersion };
          }
        }
      }
      return { version: SAVE_VERSION, records, best };
    }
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
