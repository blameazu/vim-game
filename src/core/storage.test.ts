import { describe, expect, it } from 'vitest';
import { addRecord, emptySave, loadSave, MAX_RECORDS, migrate, STORAGE_KEY, writeSave, type KeyValueStore } from './storage';
import type { PlayRecord } from './types';

class MemStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}
const throwing: KeyValueStore = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('quota');
  },
};

const rec = (over: Partial<PlayRecord> = {}): PlayRecord => ({
  levelId: 'a',
  levelVersion: 1,
  startedAt: '2026-01-01T00:00:00.000Z',
  keys: [{ key: 'l', t: 100 }],
  totalKeys: 1,
  stars: 3,
  completed: true,
  ...over,
});

describe('storage', () => {
  it('round-trips a save', () => {
    const store = new MemStore();
    const data = addRecord(emptySave(), rec());
    expect(writeSave(store, data)).toBe(true);
    expect(loadSave(store)).toEqual(data);
  });
  it('saves the format version', () => {
    const store = new MemStore();
    writeSave(store, emptySave());
    expect(JSON.parse(store.getItem(STORAGE_KEY)!).version).toBe(1);
  });
  it('never throws when storage is broken', () => {
    expect(loadSave(throwing)).toEqual(emptySave());
    expect(writeSave(throwing, emptySave())).toBe(false);
    expect(loadSave(null)).toEqual(emptySave());
  });
  it('ignores corrupt or unknown data', () => {
    const store = new MemStore();
    store.setItem(STORAGE_KEY, '{not json');
    expect(loadSave(store)).toEqual(emptySave());
    expect(migrate({ version: 999 })).toEqual(emptySave());
    expect(migrate(null)).toEqual(emptySave());
    expect(migrate({ version: 1, records: [{ bad: true }, rec()], best: { a: { stars: 'x' } } })).toEqual({
      version: 1,
      records: [rec()],
      best: {},
    });
  });
  it('keeps the best result per level', () => {
    let d = emptySave();
    d = addRecord(d, rec({ stars: 2, totalKeys: 12 }));
    d = addRecord(d, rec({ stars: 1, totalKeys: 20 }));
    expect(d.best.a).toEqual({ levelVersion: 1, stars: 2, keys: 12 });
    d = addRecord(d, rec({ stars: 2, totalKeys: 11 }));
    expect(d.best.a?.keys).toBe(11);
    d = addRecord(d, rec({ completed: false, stars: 0, totalKeys: 3 }));
    expect(d.best.a?.keys).toBe(11);
    expect(d.records).toHaveLength(4);
  });
  it('replaces best results from older level versions', () => {
    let d = addRecord(emptySave(), rec({ stars: 3, totalKeys: 5 }));
    d = addRecord(d, rec({ levelVersion: 2, stars: 1, totalKeys: 30 }));
    expect(d.best.a).toEqual({ levelVersion: 2, stars: 1, keys: 30 });
  });
  it('caps the number of records', () => {
    let d = emptySave();
    for (let i = 0; i < MAX_RECORDS + 5; i++) d = addRecord(d, rec({ totalKeys: i }));
    expect(d.records).toHaveLength(MAX_RECORDS);
    expect(d.records[0]!.totalKeys).toBe(5);
  });
});
