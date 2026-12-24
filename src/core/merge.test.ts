import { describe, expect, it } from 'vitest';
import { mergeSaves } from './merge';
import { MAX_RECORDS, addRecord, emptySave, migrate, type SaveData } from './storage';
import { syncGrowth, xpOf } from './growth';
import { LEVELS, TASKS, levelById } from '../levels';
import type { PlayRecord } from './types';

const play = (levelId: string, startedAt: string, stars: number, totalKeys: number, extra: Partial<PlayRecord> = {}): PlayRecord => {
  const l = levelById(levelId)!;
  return { levelId, levelVersion: l.version, startedAt, keys: [], totalKeys, stars, completed: true, hintsUsed: 0, ...extra };
};

function phone(): SaveData {
  let s = emptySave();
  s = addRecord(s, play(LEVELS[0]!.id, '2026-12-01T10:00:00.000Z', 3, 5));
  s = addRecord(s, play(LEVELS[1]!.id, '2026-12-02T10:00:00.000Z', 1, 40));
  s = { ...s, review: { w: { box: 1, due: '2026-12-05', last: '2026-12-02T10:00:00.000Z' } } };
  s = { ...s, growth: { ...s.growth, achieved: ['first'], quests: ['2026-W49|levels'], kata: { '2026-12-01': 2 }, week: { id: '2026-W49', quests: [{ id: 'levels', target: 5 }] } } };
  return syncGrowth(s, levelById);
}

function laptop(): SaveData {
  let s = emptySave();
  s = addRecord(s, play(LEVELS[1]!.id, '2026-12-03T10:00:00.000Z', 3, 9));
  s = addRecord(s, play(LEVELS[2]!.id, '2026-12-03T11:00:00.000Z', 2, 20, { mode: { kind: 'daily', date: '2026-12-03', tier: 'beginner' } }));
  s = { ...s, review: { w: { box: 2, due: '2026-12-10', last: '2026-12-03T10:00:00.000Z' }, f: { box: 0, due: '2026-12-04', last: '2026-12-03T11:00:00.000Z' } } };
  s = { ...s, growth: { ...s.growth, achieved: ['daily'], kata: { '2026-12-01': 1, '2026-12-03': 3 }, week: { id: '2026-W49', quests: [{ id: 'stars', target: 3 }] } } };
  return syncGrowth(s, levelById);
}

/** Compare saves without caring about the order achievements were earned in. */
const norm = (s: SaveData) => ({ ...s, growth: { ...s.growth, achieved: [...s.growth.achieved].sort() } });

describe('mergeSaves', () => {
  const a = phone();
  const b = laptop();
  const m = mergeSaves(a, b);

  it('keeps the better result of each level and every play', () => {
    expect(m.records).toHaveLength(4);
    expect(m.records.map((r) => r.startedAt)).toEqual([...m.records.map((r) => r.startedAt)].sort());
    expect(m.best[LEVELS[0]!.id]).toMatchObject({ stars: 3, keys: 5 });
    expect(m.best[LEVELS[1]!.id]).toMatchObject({ stars: 3, keys: 9 });
    expect(m.best[LEVELS[2]!.id]).toMatchObject({ stars: 2 });
  });

  it('keeps the newest review card and joins the growth evidence', () => {
    expect(m.review.w!.box).toBe(2);
    expect(m.review.f).toBeDefined();
    expect(m.growth.achieved.sort()).toEqual(['daily', 'first']);
    expect(m.growth.dailies).toEqual(['2026-12-03|beginner']);
    expect(m.growth.kata).toEqual({ '2026-12-01': 2, '2026-12-03': 3 });
    expect(m.growth.quests).toEqual(['2026-W49|levels']);
  });

  it('gives the same result in either order, and merging again changes nothing', () => {
    expect(norm(mergeSaves(b, a))).toEqual(norm(m));
    expect(norm(mergeSaves(m, a))).toEqual(norm(m));
    expect(norm(mergeSaves(m, m))).toEqual(norm(m));
  });

  it('drops what was played before a reset, in either order', () => {
    const reset: SaveData = { ...emptySave(), reset: { at: '2026-12-02T12:00:00.000Z', by: '' } };
    const r = mergeSaves(reset, m);
    expect(norm(mergeSaves(m, reset))).toEqual(norm(r));
    expect(norm(mergeSaves(r, m))).toEqual(norm(r));
    expect(r.records.map((x) => x.startedAt)).toEqual(['2026-12-03T10:00:00.000Z', '2026-12-03T11:00:00.000Z']);
    expect(Object.keys(r.best).sort()).toEqual([LEVELS[1]!.id, LEVELS[2]!.id].sort());
    expect(Object.keys(r.review).sort()).toEqual(['f', 'w']);
    expect(r.growth.quests).toEqual([]);
    expect(migrate(JSON.parse(JSON.stringify(r)))).toEqual(r);
  });

  it('never lowers XP', () => {
    const xp = (s: SaveData) => xpOf(syncGrowth(s, levelById), LEVELS, TASKS).total;
    expect(xp(m)).toBeGreaterThanOrEqual(xp(a));
    expect(xp(m)).toBeGreaterThanOrEqual(xp(b));
  });

  it('prefers a newer level version even with fewer stars', () => {
    const id = LEVELS[0]!.id;
    const old = { ...emptySave(), best: { [id]: { levelVersion: 1, stars: 3, keys: 5 } } };
    const now = { ...emptySave(), best: { [id]: { levelVersion: 2, stars: 1, keys: 50 } } };
    expect(mergeSaves(old, now).best[id]!.levelVersion).toBe(2);
    expect(mergeSaves(now, old).best[id]!.levelVersion).toBe(2);
    // The stars earned on the old version stay; the key count is the new version's.
    expect(mergeSaves(old, now).best[id]).toEqual({ levelVersion: 2, stars: 3, keys: 50 });
    expect(mergeSaves(now, old).best[id]).toEqual({ levelVersion: 2, stars: 3, keys: 50 });
  });

  it('keeps the newest records, and the best finish of a level', () => {
    const many = (from: number): SaveData => ({
      ...emptySave(),
      records: Array.from({ length: MAX_RECORDS }, (_, i) => play(LEVELS[0]!.id, new Date(Date.UTC(2026, 0, 1) + (from + i) * 60_000).toISOString(), 1, 9)),
    });
    const r = mergeSaves(many(0), many(MAX_RECORDS)).records;
    expect(r).toHaveLength(MAX_RECORDS);
    // All tie, so the first one is the best; the rest are the newest.
    expect(r[0]).toEqual(many(0).records[0]);
    expect(r.slice(1)).toEqual(many(MAX_RECORDS).records.slice(1));
    // The same on both devices, and merging again changes nothing.
    expect(mergeSaves(many(MAX_RECORDS), many(0)).records).toEqual(r);
    expect(mergeSaves({ ...emptySave(), records: r }, many(0)).records).toEqual(r);
  });
});
