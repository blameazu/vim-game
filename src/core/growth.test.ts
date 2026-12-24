import { describe, expect, it } from 'vitest';
import { goodUses, growthChange, masteryOf, practiceDays, rankIn, rankOf, syncGrowth, xpForRank, xpOf, isRewardOpen, effectiveLook, AREAS, BELTS, areaProgress } from './growth';
import { addRecord, emptySave, migrate, type SaveData } from './storage';
import { mergeSaves } from './merge';
import type { Level, PlayRecord } from './types';
import { parseKeys } from './keys';
import { LEVELS, TASKS, levelById } from '../levels';

const lvl = (id: string, rec: string, allowed: string[]): Level => ({
  kind: 'move', id, version: 1, chapter: 2, title: { en: id }, intro: [], newCommands: [], text: ['abc def ghi'],
  start: { line: 0, ch: 0 }, goals: [{ line: 0, ch: 8 }], allowed,
  hints: [{ en: 'a' }, { en: 'b' }], recommended: { keys: parseKeys(rec), reason: { en: 'r' } }, best: { keys: parseKeys(rec), proven: true },
});
const words = lvl('words', 'ww', ['w', 'h', 'j', 'k', 'l']);
const steps = lvl('steps', 'llllllll', ['h', 'j', 'k', 'l']);
const MAIN = [words, steps];
const byId = (id: string) => MAIN.find((l) => l.id === id);

const play = (levelId: string, keys: string, over: Partial<PlayRecord> = {}): PlayRecord => {
  const k = parseKeys(keys);
  return { levelId, levelVersion: 1, startedAt: '2026-12-01T10:00:00.000Z', keys: k.map((key, t) => ({ key, t })), totalKeys: k.length, stars: 3, completed: true, hintsUsed: 0, ...over };
};
const withPlays = (...plays: PlayRecord[]): SaveData => syncGrowth(plays.reduce(addRecord, emptySave()), byId);

describe('good uses and mastery', () => {
  it('counts a command only when the recommended path needs it and the play was short enough', () => {
    expect(goodUses(play('words', 'ww'), words)).toEqual(['w']);
    expect(goodUses(play('words', 'wwh', { stars: 2 }), words)).toEqual([]);
    expect(goodUses(play('words', 'w', { completed: false }), words)).toEqual([]);
    // An h j k l level never raises w, however often it is played.
    expect(goodUses(play('steps', 'llllllll'), steps)).toEqual(['l']);
  });

  it('needs different levels or days: the same level on the same day counts once', () => {
    let s = withPlays(play('words', 'ww'), play('words', 'ww'), play('words', 'ww'));
    expect(masteryOf(s, 'w')).toEqual({ level: 1, uses: 1, next: 3 });
    s = syncGrowth(addRecord(s, play('words', 'ww', { startedAt: '2026-12-02T10:00:00.000Z' })), byId);
    s = syncGrowth(addRecord(s, play('words', 'ww', { startedAt: '2026-12-03T10:00:00.000Z' })), byId);
    expect(masteryOf(s, 'w')).toEqual({ level: 2, uses: 3, next: 6 });
    expect(masteryOf(s, 'f')).toEqual({ level: 0, uses: 0, next: 1 });
  });

  it('caps mastery at 5 and keeps the evidence list short', () => {
    let s = emptySave();
    for (let d = 1; d <= 20; d++) s = syncGrowth(addRecord(s, play('words', 'ww', { startedAt: `2026-11-${String(d).padStart(2, '0')}T10:00:00.000Z` })), byId);
    expect(masteryOf(s, 'w')).toEqual({ level: 5, uses: 15, next: null });
  });
});

describe('XP', () => {
  it('follows the table: first finish, more stars, dailies, review cards', () => {
    let s = withPlays(play('words', 'wwh', { stars: 2 }));
    expect(xpOf(s, MAIN, []).total).toBe(10 + 2 * 5);
    // Replaying with the same stars earns nothing; a better star count adds only the difference.
    s = withPlays(play('words', 'wwh', { stars: 2 }), play('words', 'wwh', { stars: 2 }), play('words', 'ww', { stars: 3 }));
    expect(xpOf(s, MAIN, []).levels).toBe(25);
    const daily = { kind: 'daily' as const, date: '2026-12-01', tier: 'beginner' as const };
    s = withPlays(play('x', 'w', { mode: daily }), play('x', 'w', { mode: daily }), play('y', 'w', { mode: { ...daily, tier: 'advanced' } }));
    expect(xpOf(s, MAIN, []).dailies).toBe(30);
    const review = { kind: 'review' as const, command: 'w' };
    s = withPlays(
      play('words', 'ww', { mode: review }),
      play('words', 'ww', { mode: review }),
      play('words', 'ww', { mode: review, stars: 2 }),
      play('words', 'ww', { mode: review, startedAt: '2026-12-02T10:00:00.000Z' }),
    );
    expect(xpOf(s, MAIN, []).reviews).toBe(20);
  });

  it('never goes down when old records are dropped', () => {
    const daily = { kind: 'daily' as const, date: '2026-12-01', tier: 'beginner' as const };
    const s = withPlays(play('words', 'ww'), play('x', 'w', { mode: daily }));
    const before = xpOf(s, MAIN, []).total;
    const trimmed = syncGrowth({ ...s, records: [] }, byId);
    expect(xpOf(trimmed, MAIN, []).total).toBe(before);
    expect(masteryOf(trimmed, 'w').uses).toBe(1);
  });

  it('gives old saves (version 3) their progress at once', () => {
    const v3 = { version: 3, records: [play('words', 'ww')], best: { words: { levelVersion: 1, stars: 3, keys: 2 } }, personalBest: {}, review: {} };
    const s = syncGrowth(migrate(v3), byId);
    expect(xpOf(s, MAIN, []).total).toBe(25);
    expect(masteryOf(s, 'w').level).toBe(1);
  });

  it('returns the same save when nothing is new', () => {
    const s = withPlays(play('words', 'ww'));
    expect(syncGrowth(s, byId)).toBe(s);
  });

  it('reports what one play changed', () => {
    const before = withPlays(play('steps', 'llllllll'));
    const after = syncGrowth(addRecord(before, play('words', 'ww')), byId);
    expect(growthChange(before, after, MAIN, [])).toEqual({ xp: 25, rankBefore: 1, rankAfter: 2, beltChanged: false, mastery: [{ command: 'w', level: 1 }] });
  });
});

describe('ranks and rewards', () => {
  it('needs 50 more XP for each rank, with a new belt every two ranks', () => {
    expect([1, 2, 3, 4, 5].map(xpForRank)).toEqual([0, 50, 150, 300, 500]);
    expect(rankOf(0)).toEqual({ rank: 1, belt: 'white', into: 0, span: 50 });
    expect(rankOf(149)).toMatchObject({ rank: 2, belt: 'white', into: 99, span: 100 });
    expect(rankOf(150)).toMatchObject({ rank: 3, belt: 'yellow' });
    expect(rankOf(1_000_000).belt).toBe('black');
  });

  it('gives a black belt only for practice on ten days, and takes none away', () => {
    // Every level and task with 3 stars is enough XP.
    const all: SaveData = { ...emptySave(), best: Object.fromEntries([...LEVELS, ...TASKS].map((l) => [l.id, { levelVersion: l.version, stars: 3, keys: 9 }])) };
    const belt = (s: SaveData) => rankIn(s, LEVELS, TASKS).belt;
    const grown = (g: Partial<SaveData['growth']>): SaveData => ({ ...all, growth: { ...all.growth, ...g } });
    const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
    const reviews = (n: number) => Array.from({ length: n }, (_, i) => `w|${day(i + 1)}`);
    expect(rankIn(all, LEVELS, TASKS)).toMatchObject({ rank: 15, belt: 'brown' });
    expect(belt(grown({ reviews: reviews(9) }))).toBe('brown');
    expect(belt(grown({ reviews: reviews(10) }))).toBe('black');
    // Two on one day are one day; kata and that day's puzzle count as well.
    expect(practiceDays(grown({ reviews: [`w|${day(1)}`, `||${day(1)}`], kata: { [day(1)]: 3, [day(2)]: 1 } }))).toBe(2);
    const daily = (date: string, played: string): PlayRecord => ({ ...play('move-hjkl', 'j'), startedAt: `${played}T10:00:00.000Z`, mode: { kind: 'daily', date, tier: 'beginner' } });
    expect(practiceDays({ ...all, records: [daily(day(3), day(3)), daily(day(4), day(9))] })).toBe(1);
    // Practice without the rank is not enough.
    expect(belt({ ...emptySave(), growth: { ...emptySave().growth, reviews: reviews(10) } })).toBe('white');
    // A belt from before the rule stays, on any device it is synced to.
    const old = grown({ achieved: ['black-belt'] });
    expect(belt(old)).toBe('black');
    expect(belt(migrate(JSON.parse(JSON.stringify(old))))).toBe('black');
    expect(belt(mergeSaves(all, old))).toBe('black');
    expect(belt(mergeSaves(old, all))).toBe('black');
  });

  it('opens cosmetic rewards by rank only', () => {
    expect(isRewardOpen('gi', 'indigo', 1)).toBe(true);
    expect(isRewardOpen('gi', 'crimson', 2)).toBe(false);
    expect(isRewardOpen('gi', 'crimson', 3)).toBe(true);
    expect(isRewardOpen('gi', 'nope', 99)).toBe(false);
    expect(effectiveLook({ gi: 'crimson', dojo: 'night', cursor: 'ember' }, 3)).toEqual({ gi: 'crimson', dojo: 'night', cursor: 'classic' });
  });

  it('can reach every belt with the real game: 3 stars on every level and task reach the rank of a black belt, 2 stars do not', () => {
    let s = emptySave();
    for (const l of [...LEVELS, ...TASKS]) s = addRecord(s, { ...play(l.id, ''), keys: l.recommended.keys.map((key, t) => ({ key, t })), totalKeys: l.recommended.keys.length, levelVersion: l.version });
    s = syncGrowth(s, levelById);
    const xp = xpOf(s, LEVELS, TASKS);
    expect(xp.levels).toBe(LEVELS.length * 25);
    expect(xp.tasks).toBe(TASKS.length * 35);
    expect(rankOf(xp.total)).toMatchObject({ rank: 15, belt: 'black' });
    const twoStars = BELTS.indexOf(rankOf(LEVELS.length * 20 + TASKS.length * 30).belt);
    expect(twoStars).toBeGreaterThanOrEqual(BELTS.indexOf('blue'));
    expect(twoStars).toBeLessThan(BELTS.indexOf('black'));
    // Every dojo command appears in some recommended path, so every area can grow.
    for (const area of AREAS) expect(areaProgress(s, area), area.id).toBeGreaterThan(0);
  });
});
