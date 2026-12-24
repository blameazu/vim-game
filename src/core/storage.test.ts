import { describe, expect, it } from 'vitest';
import { bestKnown, saveFinishedPlay } from './progress';
import type { Level } from './types';
import { addRecord, emptySave, loadSave, MAX_KEYS, MAX_RECORDS, MAX_UNFINISHED_KEYS, migrate, STORAGE_KEY, writeSave, type KeyValueStore } from './storage';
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
  hintsUsed: 0,
  ...over,
});

describe('storage', () => {
  it('cuts the keys of a long attempt that was not finished, not those of a finished one', () => {
    const keys = Array.from({ length: MAX_UNFINISHED_KEYS + 5 }, (_, t) => ({ key: 'j', t }));
    const [cut, whole] = [false, true].map((completed) => addRecord(emptySave(), rec({ keys, totalKeys: keys.length, completed })).records[0]!);
    expect(cut!.keys).toHaveLength(MAX_UNFINISHED_KEYS);
    expect(cut!.totalKeys).toBe(keys.length);
    expect(whole!.keys).toHaveLength(keys.length);
  });

  it('round-trips a save', () => {
    const store = new MemStore();
    const data = addRecord(emptySave(), rec());
    expect(writeSave(store, data)).toBe(true);
    expect(loadSave(store)).toEqual(data);
  });
  it('saves the format version', () => {
    const store = new MemStore();
    writeSave(store, emptySave());
    expect(JSON.parse(store.getItem(STORAGE_KEY)!).version).toBe(4);
  });
  it('never throws when storage is broken', () => {
    expect(loadSave(throwing)).toEqual(emptySave());
    expect(writeSave(throwing, emptySave())).toBe(false);
    expect(loadSave(null)).toEqual(emptySave());
  });
  it('reads a save from a newer version that was taken back, as far as it understands it', () => {
    const now = addRecord(emptySave(), rec());
    expect(migrate({ ...now, version: 5, somethingNew: { a: 1 } })).toEqual(now);
    for (const version of ['5', null, 4.5, -1]) expect(migrate({ ...now, version })).toEqual(emptySave());
  });
  it('a worse play of an older level version, stored by an older game in place of the better one, takes no stars away', () => {
    const save = { ...emptySave(), records: [rec({ levelVersion: 2, stars: 3, totalKeys: 5 }), rec({ levelVersion: 1, stars: 2, totalKeys: 9 })] };
    const id = save.records[0]!.levelId;
    expect(migrate({ ...save, best: { [id]: { levelVersion: 1, stars: 2, keys: 9 } } }).best).toEqual({ [id]: { levelVersion: 2, stars: 3, keys: 5 } });
    expect(migrate({ ...save, best: {} }).best, 'adds none').toEqual({});
  });
  it('ignores corrupt or unknown data', () => {
    const store = new MemStore();
    store.setItem(STORAGE_KEY, '{not json');
    expect(loadSave(store)).toEqual(emptySave());
    expect(migrate({ version: 999 })).toEqual(emptySave());
    expect(migrate(null)).toEqual(emptySave());
    expect(migrate({ version: 2, records: [{ bad: true }, rec()], best: { a: { stars: 'x' } }, personalBest: { a: { keys: 3 } } })).toEqual({
      version: 4,
      records: [rec()],
      best: {},
      personalBest: {},
      review: {},
      growth: { dailies: [], reviews: [], uses: {}, achieved: [], quests: [], kata: {} },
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
  it('starts the key count again when a level changes, but keeps the stars', () => {
    let d = addRecord(emptySave(), rec({ stars: 3, totalKeys: 5 }));
    d = addRecord(d, rec({ levelVersion: 2, stars: 1, totalKeys: 30 }));
    expect(d.best.a).toEqual({ levelVersion: 2, stars: 3, keys: 30 });
    d = addRecord(d, rec({ levelVersion: 2, stars: 2, totalKeys: 12 }));
    expect(d.best.a).toEqual({ levelVersion: 2, stars: 3, keys: 12 });
    // An old tab that still has the first version changes nothing.
    expect(addRecord(d, rec({ levelVersion: 1, stars: 2, totalKeys: 4 })).best.a).toEqual(d.best.a);
  });
  it('caps the number of records', () => {
    let d = emptySave();
    for (let i = 0; i < MAX_RECORDS + 5; i++) d = addRecord(d, rec({ totalKeys: i }));
    expect(d.records).toHaveLength(MAX_RECORDS);
    // The best finish stays; after it come the newest.
    expect(d.records.slice(0, 2).map((r) => r.totalKeys)).toEqual([0, 6]);
  });
  it('caps the keys over all records, so a year of long plays still fits on the server', () => {
    const long = (at: number, extra = {}) => rec({ startedAt: new Date(at * 60_000).toISOString(), keys: Array.from({ length: 200 }, (_, t) => ({ key: 'l', t: t * 1000 })), totalKeys: 200, stars: 1, ...extra });
    let d = addRecord(emptySave(), rec({ levelId: 'first', totalKeys: 3, keys: [{ key: 'w', t: 1 }], startedAt: new Date(0).toISOString() }));
    for (let i = 1; i <= 600; i++) d = addRecord(d, long(i));
    expect(d.records.reduce((n, r) => n + r.keys.length, 0)).toBeLessThanOrEqual(MAX_KEYS);
    expect(d.records[0]!.levelId).toBe('first');
    expect(d.records.at(-1)!.startedAt).toBe(new Date(600 * 60_000).toISOString());
    expect(JSON.stringify(d).length).toBeLessThan(1_900_000);
    // One play longer than the limit is still there right after it was made.
    d = addRecord(d, long(601, { keys: Array.from({ length: MAX_KEYS + 1 }, () => ({ key: 'l', t: 1 })) }));
    expect(d.records.at(-1)!.keys).toHaveLength(MAX_KEYS + 1);
  });
  it('gives up old plays, not stars, when the browser has little room', () => {
    let d = emptySave();
    for (let i = 0; i < 300; i++) d = addRecord(d, rec({ totalKeys: i, startedAt: new Date(i * 60_000).toISOString() }));
    const small = (room: number) => {
      const store = new MemStore();
      const set = store.setItem.bind(store);
      store.setItem = (k, v) => {
        if (v.length > room) throw new Error('QuotaExceededError');
        set(k, v);
      };
      return store;
    };
    const some = small(JSON.stringify(d).length - 1);
    expect(writeSave(some, d)).toBe(true);
    expect(loadSave(some).records).toEqual(d.records.slice(-Math.floor(d.records.length / 2)));
    const least = small(JSON.stringify({ ...d, records: [] }).length);
    expect(writeSave(least, d)).toBe(true);
    expect(loadSave(least)).toEqual({ ...d, records: [] });
    expect(writeSave(small(10), d)).toBe(false);
  });
  it('reads stage 1 saves (version 1) without losing progress', () => {
    const { hintsUsed: _h, ...old } = rec({ stars: 2, totalKeys: 12 });
    const v1 = { version: 1, records: [old], best: { a: { levelVersion: 1, stars: 2, keys: 12 } } };
    const store = new MemStore();
    store.setItem(STORAGE_KEY, JSON.stringify(v1));
    const d = loadSave(store);
    expect(d.version).toBe(4);
    expect(d.best.a).toEqual({ levelVersion: 1, stars: 2, keys: 12 });
    expect(d.records[0]).toMatchObject({ totalKeys: 12, hintsUsed: 0 });
    expect(d.personalBest).toEqual({});
  });
  it('reads stage 2 saves (version 2) without losing progress', () => {
    const v2 = {
      version: 2,
      records: [rec({ stars: 2, totalKeys: 12, hintsUsed: 1 })],
      best: { a: { levelVersion: 1, stars: 2, keys: 12 } },
      personalBest: { a: { levelVersion: 1, keys: ['$'] } },
    };
    const store = new MemStore();
    store.setItem(STORAGE_KEY, JSON.stringify(v2));
    const d = loadSave(store);
    expect(d).toEqual({ ...v2, version: 4, review: {}, growth: { dailies: [], reviews: [], uses: {}, achieved: [], quests: [], kata: {} } });
  });
  it('keeps play modes and review cards, and drops broken ones', () => {
    const daily = rec({ mode: { kind: 'daily', date: '2026-12-07', tier: 'beginner' } });
    const review = rec({ mode: { kind: 'review', command: 'f' } });
    const d = migrate({
      version: 3,
      records: [daily, review, rec({ mode: { kind: 'daily', date: 7 } as never })],
      best: {},
      personalBest: {},
      review: { f: { box: 1, due: '2026-12-10', last: '2026-12-07T10:00:00.000Z' }, w: { box: 'x' } },
    });
    expect(d.records).toEqual([daily, review, rec()]);
    expect(d.review).toEqual({ f: { box: 1, due: '2026-12-10', last: '2026-12-07T10:00:00.000Z' } });
  });
  it('keeps growth evidence (version 4), dropping broken entries and duplicates', () => {
    const d = migrate({
      version: 4,
      records: [],
      best: {},
      personalBest: {},
      review: {},
      growth: { dailies: ['2026-12-07|beginner', 3, '2026-12-07|beginner'], reviews: 'x', uses: { w: ['a|2026-12-07'], f: [], b: 'no' } },
    });
    expect(d.growth).toEqual({ dailies: ['2026-12-07|beginner'], reviews: [], uses: { w: ['a|2026-12-07'] }, achieved: [], quests: [], kata: {} });
    expect(migrate({ version: 3, records: [], best: {}, personalBest: {}, review: {} }).growth).toEqual({ dailies: [], reviews: [], uses: {}, achieved: [], quests: [], kata: {} });
  });
});

describe('personal best', () => {
  const level = {
    kind: 'move', id: 'p', version: 3, chapter: 4, title: { en: 'p' }, intro: [], newCommands: [], text: ['abc'],
    start: { line: 0, ch: 0 }, goals: [{ line: 0, ch: 2 }], allowed: ['l', '/'], hints: [{ en: 'a' }, { en: 'b' }],
    recommended: { keys: ['l', 'l'], reason: { en: 'r' } }, best: { keys: ['l', 'l'], proven: false },
  } as const satisfies Level;
  const play = (keys: string[], completed = true): PlayRecord => ({
    levelId: 'p', levelVersion: 3, startedAt: '', keys: keys.map((key, t) => ({ key, t })), totalKeys: keys.length, stars: 3, completed, hintsUsed: 0,
  });

  it('is saved only when a finished play beats an unproven best known path', () => {
    let r = saveFinishedPlay(emptySave(), level, play(['l', 'l']));
    expect(r.save.personalBest).toEqual({});
    r = saveFinishedPlay(r.save, level, play(['$']));
    expect(r.known).toMatchObject({ keys: ['l', 'l'], mine: false });
    expect(r.save.personalBest.p).toEqual({ levelVersion: 3, keys: ['$'] });
    expect(bestKnown(level, r.save)).toEqual({ keys: ['$'], proven: false, mine: true });
    // Unfinished plays and proven levels never count.
    expect(saveFinishedPlay(emptySave(), level, play(['x'], false)).save.personalBest).toEqual({});
    expect(saveFinishedPlay(emptySave(), { ...level, best: { keys: ['l', 'l'], proven: true } }, play(['$'])).save.personalBest).toEqual({});
  });

  it('ignores a personal best from an older level version', () => {
    const save = { ...emptySave(), personalBest: { p: { levelVersion: 2, keys: ['$'] } } };
    expect(bestKnown(level, save).mine).toBe(false);
  });
});
