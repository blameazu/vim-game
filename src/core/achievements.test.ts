import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newAchievements, syncAchievements, type AchievementContext } from './achievements';
import { syncGrowth } from './growth';
import { addRecord, emptySave, migrate, setPersonalBest, type SaveData } from './storage';
import type { PlayRecord } from './types';
import { LEVELS, TASKS, levelById } from '../levels';
import { enPages } from '../i18n/en-pages';
import { zhTW } from '../i18n/zh-TW';

const ctx = (save: SaveData): AchievementContext => ({ save: syncGrowth(save, levelById), main: LEVELS, tasks: TASKS, levelById });
const sync = (save: SaveData) => syncAchievements(ctx(save));
const play = (levelId: string, over: Partial<PlayRecord> = {}): PlayRecord => {
  const l = levelById(levelId)!;
  return {
    levelId, levelVersion: l.version, startedAt: '2026-12-01T10:00:00.000Z', keys: l.recommended.keys.map((key, t) => ({ key, t })),
    totalKeys: l.recommended.keys.length, stars: 3, completed: true, hintsUsed: 0, ...over,
  };
};

describe('achievements', () => {
  it('has a name and a how-to in every language, and unique ids', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(enPages.achievements.list[id], id).toHaveLength(2);
      expect(zhTW.achievements.list[id], id).toHaveLength(2);
    }
    expect(Object.keys(enPages.achievements.list).sort()).toEqual([...ids].sort());
  });

  it('a new player has none; the first finished level earns the first ones', () => {
    expect(sync(emptySave()).growth.achieved).toEqual([]);
    const s = sync(addRecord(emptySave(), play(LEVELS[0]!.id)));
    expect(s.growth.achieved).toEqual(['first-level', 'three-stars']);
  });

  it('notices playing under the recommended path, a comeback and a new best known', () => {
    const l = LEVELS.find((x) => x.best.keys.length < x.recommended.keys.length)!;
    let s = addRecord(emptySave(), play(l.id, { stars: 1, totalKeys: 99 }));
    s = addRecord(s, { ...play(l.id), keys: l.best.keys.map((key, t) => ({ key, t })), totalKeys: l.best.keys.length });
    s = setPersonalBest(s, l.id, { levelVersion: l.version, keys: ['x'] });
    const got = sync(s).growth.achieved;
    expect(got).toEqual(expect.arrayContaining(['under-par', 'comeback', 'new-best-known']));
  });

  it('counts daily puzzles on any 7 days, not only in a row', () => {
    let s = emptySave();
    for (const d of ['01', '03', '05', '07', '09', '11', '13']) {
      s = addRecord(s, play(LEVELS[0]!.id, { mode: { kind: 'daily', date: `2026-11-${d}`, tier: 'beginner' }, startedAt: `2026-11-${d}T12:00:00.000Z` }));
    }
    expect(sync(s).growth.achieved).toEqual(expect.arrayContaining(['first-daily', 'seven-days']));
    expect(sync(s).growth.achieved).not.toContain('both-tiers');
  });

  it('gives an old save (version 3) everything it already earned, and never takes one away', () => {
    const best: Record<string, unknown> = {};
    for (const l of LEVELS) best[l.id] = { levelVersion: l.version, stars: 3, keys: 1 };
    const s = sync(migrate({ version: 3, records: [], best, personalBest: {}, review: {} }));
    expect(s.growth.achieved).toEqual(expect.arrayContaining(['survivor', 'mover', 'editor', 'perfect-chapter', 'all-three-stars', 'green-belt']));
    // Records and best results gone: achievements stay.
    const later = sync({ ...s, records: [], best: {} });
    expect(later.growth.achieved).toEqual(s.growth.achieved);
    expect(newAchievements(s, later)).toEqual([]);
  });

  it('never leaves a stretch of the path with nothing to earn', () => {
    let s = emptySave();
    let last = 0;
    let longest = 0;
    LEVELS.forEach((l, i) => {
      const before = s;
      s = sync(addRecord(s, play(l.id, { stars: 2, totalKeys: l.recommended.keys.length + 1 })));
      if (newAchievements(before, s).length > 0) last = i;
      longest = Math.max(longest, i - last);
    });
    expect(longest).toBeLessThanOrEqual(30);
  });

  it('returns the same save when nothing is new', () => {
    const s = sync(addRecord(emptySave(), play(LEVELS[0]!.id)));
    expect(syncAchievements({ save: s, main: LEVELS, tasks: TASKS, levelById })).toBe(s);
  });
});
