import { describe, expect, it } from 'vitest';
import { LEVELS, levelById, TASKS } from '../levels';
import type { MoveLevel } from './types';
import { emptySave, type SaveData } from './storage';
import { goalProgress } from './goals';
import { simulate } from './motions';
import { naiveKeys } from './naive';
import { START, LADDER } from './endless';
import { learnedCommands } from './progress';
import { DAILY_MOVES } from './endlessDaily';
import { DAILY_SET_AFTER, ENDLESS_READY, chapterJustDone, inviteToEndless, isNewcomer, raceFrames, stepByStep } from './newcomer';

const saveUpTo = (n: number): SaveData => ({
  ...emptySave(),
  best: Object.fromEntries(LEVELS.slice(0, n).map((l) => [l.id, { levelVersion: l.version, stars: 1 as const, keys: 99 }])),
});
const index = (id: string) => LEVELS.findIndex((l) => l.id === id);

describe('the race on the first visit', () => {
  const level = levelById(ENDLESS_READY) as MoveLevel;
  it('walks to every target, and is the honest cost with h j k l only', () => {
    const keys = stepByStep(level);
    const progress = goalProgress(level, simulate(level.text, level.start, keys));
    expect(progress[progress.length - 1]).toBe(level.goals.length);
    expect(keys.length).toBe(naiveKeys(level)!.keys);
  });
  it('shows the walks the real motions take', () => {
    const { slow, fast } = raceFrames(level);
    expect(slow).toEqual(simulate(level.text, level.start, stepByStep(level)));
    expect(fast).toEqual(simulate(level.text, level.start, level.recommended.keys));
  });
});

describe('chapterJustDone', () => {
  it('names what a chapter taught and what comes next, only the first time', () => {
    const last = index('survive-challenge');
    expect(chapterJustDone(LEVELS, LEVELS[last]!, saveUpTo(last))).toEqual({
      levels: { done: last + 1, total: LEVELS.length, half: false },
      partLeft: 4,
      pathDone: false,
      tasks: [],
      chapter: 0,
      commands: ['i', '<Esc>', 'x', 'u', ':wq'],
      next: { chapter: 1, commands: ['h', 'j', 'k', 'l'] },
      optional: [],
    });
    expect(chapterJustDone(LEVELS, LEVELS[last]!, saveUpTo(last + 1))).toBeNull();
    expect(chapterJustDone(LEVELS, LEVELS[0]!, emptySave())).toBeNull();
  });
  it('names the real tasks it opens, once', () => {
    const last = index('macro-challenge');
    expect(chapterJustDone(LEVELS, LEVELS[last]!, saveUpTo(last), TASKS)?.tasks.map((l) => l.id)).toEqual(['task-html-list']);
    // Every task is announced by the chapter that opens it.
    const announced = LEVELS.flatMap((l, i) => chapterJustDone(LEVELS, l, saveUpTo(i), TASKS)?.tasks ?? []);
    expect(announced.map((l) => l.id).sort()).toEqual(TASKS.map((l) => l.id).sort());
  });
  it('says you are past the middle once', () => {
    const half = LEVELS.flatMap((l, i) => (chapterJustDone(LEVELS, l, saveUpTo(i))?.levels.half ? [i + 1] : []));
    expect(half).toHaveLength(1);
    expect(half[0]! * 2).toBeGreaterThanOrEqual(LEVELS.length);
  });
  it('has no next chapter at the end', () => {
    const last = LEVELS.length - 1;
    expect(chapterJustDone(LEVELS, LEVELS[last]!, saveUpTo(last))?.next).toBeUndefined();
  });
});

describe('the daily set', () => {
  it('opens once every move it uses has been taught, and not later', () => {
    const missing = (i: number) => DAILY_MOVES.filter((m) => !learnedCommands(LEVELS, i).has(m));
    const taught = LEVELS.findIndex((_, i) => missing(i).length === 0);
    expect(missing(index(DAILY_SET_AFTER))).toEqual([]);
    // At the end of the chapter that teaches the last one, like the other daily rows.
    expect(LEVELS[taught]!.chapter).toBe(LEVELS[index(DAILY_SET_AFTER)]!.chapter);
  });
});

describe('inviteToEndless', () => {
  const ready = index(ENDLESS_READY);
  it('waits until every move endless practice starts with is learned', () => {
    const known = learnedCommands(LEVELS, ready);
    expect(LADDER.slice(0, START).every((c) => known.has(c))).toBe(true);
    for (let i = 0; i < ready; i++) expect(inviteToEndless(LEVELS, LEVELS[i]!, saveUpTo(i), 0)).toBe(false);
  });
  it('asks at that level and at the end of its chapter, until it was tried', () => {
    const asked = LEVELS.filter((l, i) => inviteToEndless(LEVELS, l, saveUpTo(i), 0)).map((l) => l.id);
    expect(asked).toEqual([ENDLESS_READY, 'move-mix']);
    expect(inviteToEndless(LEVELS, LEVELS[ready]!, saveUpTo(ready), 3)).toBe(false);
    expect(inviteToEndless(LEVELS, LEVELS[ready]!, saveUpTo(ready + 1), 0)).toBe(false);
  });
});

it('a newcomer has finished nothing', () => {
  expect(isNewcomer(emptySave())).toBe(true);
  expect(isNewcomer(saveUpTo(1))).toBe(false);
});
