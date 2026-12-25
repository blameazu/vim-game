import { describe, expect, it } from 'vitest';
import { chooseQuests, ensureWeek, isoWeek, keepWeek, questDone, questProgress, syncQuests, type QuestContext } from './quests';
import { syncGrowth, xpOf } from './growth';
import { addRecord, emptySave, type SaveData } from './storage';
import { learnedSoFar } from './progress';
import type { PlayRecord } from './types';
import { LEVELS, TASKS, levelById } from '../levels';
import { addDays } from './daily';
import { splitCommands } from './commands';

const ctx = (save: SaveData, dailiesOpen = true): QuestContext => ({ save, main: LEVELS, levelById, dailiesOpen, learned: learnedSoFar(LEVELS, save) });
const play = (levelId: string, at: string, over: Partial<PlayRecord> = {}): PlayRecord => {
  const l = levelById(levelId)!;
  return { levelId, levelVersion: l.version, startedAt: `${at}T10:00:00.000Z`, keys: l.recommended.keys.map((key, t) => ({ key, t })), totalKeys: l.recommended.keys.length, stars: 3, completed: true, hintsUsed: 0, ...over };
};

describe('ISO weeks', () => {
  it('start on Monday and use the ISO year', () => {
    expect(isoWeek('2026-12-08')).toEqual({ id: '2026-W50', monday: '2026-12-07' });
    expect(isoWeek('2026-12-07')).toEqual({ id: '2026-W50', monday: '2026-12-07' });
    expect(isoWeek('2026-12-13')).toEqual({ id: '2026-W50', monday: '2026-12-07' });
    expect(isoWeek('2026-12-14').id).toBe('2026-W51');
    expect(isoWeek('2027-01-01')).toEqual({ id: '2026-W53', monday: '2026-12-28' });
    expect(isoWeek('2021-01-04').id).toBe('2021-W01');
  });
});

describe('goals after a merge', () => {
  const at = (id?: string): SaveData => {
    const s = emptySave();
    return id ? { ...s, growth: { ...s.growth, week: { id, quests: [{ id: 'levels', target: id.length }] } } } : s;
  };
  it('a later week from a clock that is ahead does not replace this week', () => {
    const mine = at('2026-W52');
    expect(keepWeek(at('2026-W53'), mine, '2026-12-27').growth.week).toBe(mine.growth.week);
  });
  it('everything else stays as merged', () => {
    const merged = at('2026-W52');
    // This week from both, a new week that began, progress put aside for another player.
    expect(keepWeek(merged, at('2026-W52'), '2026-12-27')).toBe(merged);
    expect(keepWeek(merged, at('2026-W51'), '2026-12-27')).toBe(merged);
    expect(keepWeek(at(), at('2026-W52'), '2026-12-27').growth.week).toBeUndefined();
  });
});

describe('weekly quests', () => {
  it('a new player gets play, stars and under-par quests', () => {
    expect(chooseQuests(ctx(emptySave(), false))).toEqual([
      { id: 'levels', target: 10 },
      { id: 'stars', target: 7 },
      { id: 'under', target: 5 },
    ]);
  });

  it('asks for more after a week with many levels, not after a slow one', () => {
    let s = emptySave();
    for (const l of LEVELS.slice(0, 9)) s = addRecord(s, play(l.id, '2026-12-08'));
    expect(chooseQuests(ctx(s), '2026-12-14')[0]).toEqual({ id: 'levels', target: 5 });
    s = addRecord(s, play(LEVELS[9]!.id, '2026-12-13'));
    expect(chooseQuests(ctx(s), '2026-12-14')[0]).toEqual({ id: 'levels', target: 10 });
    expect(chooseQuests(ctx(s), '2026-12-21')[0]).toEqual({ id: 'levels', target: 5 });
  });

  it('a player with dailies open practices the command they leave out most', () => {
    let s = emptySave();
    for (const l of LEVELS.slice(0, 20)) s = addRecord(s, play(l.id, '2026-12-01'));
    // Finished "Find a letter" without f, many times.
    const f = levelById('find-f') ?? LEVELS.find((l) => l.newCommands.some((c) => c.keys.startsWith('f')))!;
    s = addRecord(s, play(f.id, '2026-12-02', { keys: [...'llllllllllll'].map((key, t) => ({ key, t })), totalKeys: 12, stars: 1 }));
    expect(chooseQuests(ctx(s))).toEqual([
      { id: 'levels', target: 5 },
      { id: 'daily', target: 3 },
      { id: 'skill:f', target: 3 },
    ]);
  });

  it('keeps the same quests all week and picks new ones next week', () => {
    const s = ensureWeek(ctx(emptySave(), false), '2026-12-08');
    expect(s.growth.week?.id).toBe('2026-W50');
    // Mid-week changes do not touch them.
    expect(ensureWeek(ctx(s, true), '2026-12-13')).toBe(s);
    expect(ensureWeek(ctx(s, true), '2026-12-14').growth.week).toMatchObject({ id: '2026-W51', quests: [{ id: 'levels' }, { id: 'daily' }, { id: 'under' }] });
  });

  it('counts only this week, finishes quests once and gives 30 XP each', () => {
    let s = ensureWeek(ctx(emptySave(), false), '2026-12-08');
    s = addRecord(s, play(LEVELS[0]!.id, '2026-12-06')); // last week
    for (const l of LEVELS.slice(0, 7)) s = addRecord(s, play(l.id, '2026-12-08'));
    s = addRecord(s, play(LEVELS[0]!.id, '2026-12-09')); // same level again
    const week = s.growth.week!;
    expect(questProgress(s, week.id, week.quests[0]!, levelById)).toBe(7);
    expect(questProgress(s, week.id, week.quests[1]!, levelById)).toBe(7);
    s = syncGrowth(syncQuests(s, levelById), levelById);
    expect(questDone(s, week.id, week.quests[0]!)).toBe(false);
    expect(questDone(s, week.id, week.quests[1]!)).toBe(true);
    expect(questDone(s, week.id, week.quests[2]!)).toBe(true);
    expect(xpOf(s, LEVELS, TASKS).quests).toBe(60);
    for (const l of LEVELS.slice(7, 10)) s = addRecord(s, play(l.id, '2026-12-10'));
    s = syncQuests(s, levelById);
    expect(s.growth.quests).toEqual(['2026-W50|stars', '2026-W50|under', '2026-W50|levels']);
    expect(syncQuests(s, levelById)).toBe(s);
  });

  it('after the path, no skill comes twice in a row, and each can be done in three levels (stage 149)', () => {
    let s = emptySave();
    for (const l of LEVELS) s = addRecord(s, play(l.id, '2026-12-01'));
    // One old slip, never repeated.
    const f = levelById('find-f') ?? LEVELS.find((l) => l.newCommands.some((c) => c.keys.startsWith('f')))!;
    s = addRecord(s, play(f.id, '2026-12-02', { keys: [...'llllllllllll'].map((key, t) => ({ key, t })), totalKeys: 12, stars: 1 }));
    s = syncGrowth(s, levelById);
    const skills: string[] = [];
    for (let week = 0; week < 26; week++) {
      const day = addDays('2026-12-07', week * 7);
      s = ensureWeek(ctx(s), day);
      const skill = s.growth.week!.quests[2]!.id.replace('skill:', '');
      expect(LEVELS.filter((l) => splitCommands(l.recommended.keys).some((c) => c.parts.includes(skill))).length, skill).toBeGreaterThanOrEqual(3);
      // The slip was reviewed in the first week.
      if (week === 0) s = { ...s, review: { ...s.review, f: { box: 1, due: '2026-12-20', last: `${day}T10:00:00.000Z` } } };
      skills.push(skill);
    }
    expect(skills[0]).toBe('f');
    expect(skills.every((x, i) => x !== skills[i - 1])).toBe(true);
    expect(skills.slice(4)).not.toContain('f');
    expect(new Set(skills).size).toBeGreaterThanOrEqual(9);
  });
});
