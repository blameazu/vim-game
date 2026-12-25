import { isOptional } from './optional';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../levels';
import { zhTW } from '../i18n/zh-TW';
import { enPages } from '../i18n/en-pages';
import { en } from '../i18n/en';
import { lastLearned } from './comeback';
import { AREAS, goodUses } from './growth';
import { stepByStep } from './newcomer';
import { emptySave, type SaveData } from './storage';
import type { MoveLevel, PlayRecord } from './types';
import { PART_STARTS, commandCount, currentPart, learnedLastTime, partOf, partProgress } from './way';

const play = (id: string, day: string, mode?: PlayRecord['mode']): PlayRecord => {
  const l = LEVELS.find((x) => x.id === id)!;
  return { levelId: id, levelVersion: l.version, startedAt: `${day}T08:00:00.000Z`, keys: l.recommended.keys.map((key, t) => ({ key, t })), totalKeys: l.recommended.keys.length, hintsUsed: 0, completed: true, stars: 3, ...(mode ? { mode } : {}) };
};
const after = (n: number): SaveData => ({ ...emptySave(), best: Object.fromEntries(LEVELS.slice(0, n).map((l) => [l.id, { levelVersion: l.version, stars: 3, keys: 5 }])) });

describe('the parts of the path', () => {
  it('each has a name in both languages, and every chapter says what it lets the player do', () => {
    const chapters = [...new Set(LEVELS.map((l) => l.chapter))];
    for (const s of [en, zhTW]) expect(s.parts).toHaveLength(PART_STARTS.length);
    for (const s of [enPages, zhTW]) expect(chapters.filter((ch) => !s.chapterEnd.canDo[ch])).toEqual([]);
  });
  it('hold every level once, an optional one from when it is finished', () => {
    const total = (save: SaveData) => partProgress(LEVELS, save).reduce((n, p) => n + p.total, 0);
    expect(total(emptySave())).toBe(LEVELS.filter((l) => !isOptional(l)).length);
    expect(total(after(LEVELS.length))).toBe(LEVELS.length);
    expect([0, 4, 5, 8, 9, 23, 24, 31].map(partOf)).toEqual([0, 0, 1, 1, 2, 3, 4, 4]);
  });
  it('the current one is where the next level is; none is when all are done', () => {
    const first = LEVELS.findIndex((l) => l.chapter === 5);
    expect(currentPart(LEVELS, after(first - 1))).toBe(0);
    expect(currentPart(LEVELS, after(first))).toBe(1);
    expect(currentPart(LEVELS, { ...emptySave(), start: { chapter: 9, at: '2026-12-01T00:00:00.000Z' } })).toBe(2);
    expect(currentPart(LEVELS, after(LEVELS.length))).toBeNull();
  });
});

it('counts learned commands once, and those used well several times', () => {
  const s = after(6);
  expect(commandCount(LEVELS, s)).toEqual({ learned: 9, practiced: 0 });
  s.growth.uses = { h: ['a', 'b', 'c', 'd', 'e', 'f'], j: ['a'] };
  expect(commandCount(LEVELS, s)).toEqual({ learned: 9, practiced: 1 });
  // Never more practiced than learned: this player started further on.
  s.growth.uses.fx = s.growth.uses.count = s.growth.uses.h!;
  expect(commandCount(LEVELS, s)).toEqual({ learned: 11, practiced: 3 });
});

describe('what was learned last time', () => {
  const records = [play('move-hjkl', '2026-12-01'), play('move-w-b', '2026-12-03'), play('move-e', '2026-12-03'), play('move-hjkl', '2026-12-03')];
  it('is the last day with new commands, without levels only played again', () => {
    expect(learnedLastTime(LEVELS, { ...emptySave(), records }, '2026-12-05')).toEqual(['w', 'b', 'e']);
  });
  it('is gone once a level is finished today, but a review leaves it', () => {
    expect(learnedLastTime(LEVELS, { ...emptySave(), records: [...records, play('move-0-dollar', '2026-12-05')] }, '2026-12-05')).toEqual([]);
    const review = play('move-hjkl', '2026-12-05', { kind: 'review', command: 'h' });
    expect(learnedLastTime(LEVELS, { ...emptySave(), records: [...records, review] }, '2026-12-05')).not.toEqual([]);
  });
  it('leaves out what was known before: a count is introduced for moves and again for .', () => {
    const both = [play('counts', '2026-12-01'), play('again-at-colon', '2026-12-04'), play('again-count-dot', '2026-12-04')];
    expect(learnedLastTime(LEVELS, { ...emptySave(), records: both }, '2026-12-05')).toEqual(['@:']);
  });
  it('leaves out what the player got through without, until they use it (stage 139)', () => {
    const level = LEVELS.find((l) => l.id === 'repeat-find')!;
    const keys = stepByStep(level as MoveLevel).map((key, t) => ({ key, t }));
    const long: PlayRecord = { ...play('repeat-find', '2026-12-03'), keys, totalKeys: keys.length, stars: 1 };
    const save = { ...emptySave(), best: { 'repeat-find': { levelVersion: level.version, stars: 1 as const, keys: keys.length } }, records: [play('till-t', '2026-12-03'), long] };
    expect(learnedLastTime(LEVELS, save, '2026-12-05')).toEqual(['t', 'T']);
    expect(lastLearned(LEVELS, save)).toEqual([]);
    expect(learnedLastTime(LEVELS, { ...save, records: [...save.records, play('repeat-find', '2026-12-03', { kind: 'review', command: ';' })] }, '2026-12-05')).toEqual(['t', 'T', ';', ',']);
  });
  it('is nothing when the last day was only practice', () => {
    expect(learnedLastTime(LEVELS, { ...emptySave(), records: [...records, play('move-w-b', '2026-12-04', { kind: 'review', command: 'w' })] }, '2026-12-05')).toEqual([]);
  });
  it('is nothing for a save without records', () => expect(learnedLastTime(LEVELS, after(30), '2026-12-05')).toEqual([]));
});

it('the dojo has a place for every command the path gives mastery for', () => {
  const shown = new Set<string>(AREAS.flatMap((a) => [...a.commands]));
  const used = new Set(LEVELS.flatMap((l) => goodUses(play(l.id, '2026-12-01'), l)));
  expect([...used].filter((c) => !shown.has(c))).toEqual([]);
  expect([...shown].filter((c) => !used.has(c))).toEqual([]);
});
