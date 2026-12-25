import { describe, expect, it } from 'vitest';
import { daysAway, lastLearned, settledIn } from './comeback';
import { REVIEWS_A_DAY, reviewQueue } from './review';
import { splitCommands } from './commands';
import { emptySave, setReviewCard, type SaveData } from './storage';
import { LEVELS, levelById } from '../levels';

/** How many levels are finished right after V was learned. */
const AT = LEVELS.findIndex((l) => l.id === 'visual-line') + 1;

/** The first `n` levels finished on `date` with the recommended path: nothing was ever missed. */
function perfect(n: number, date: string): SaveData {
  const save = emptySave();
  for (const l of LEVELS.slice(0, n)) {
    const keys = l.recommended.keys;
    save.records.push({ levelId: l.id, levelVersion: l.version, startedAt: `${date}T10:00:00.000Z`, keys: keys.map((key, t) => ({ key, t })), totalKeys: keys.length, stars: 3, completed: true, hintsUsed: 0 });
    save.best[l.id] = { levelVersion: l.version, stars: 3, keys: keys.length };
  }
  return save;
}

describe('coming back after a break', () => {
  it('counts the days since the last day of play, and ignores today', () => {
    const save = perfect(3, '2026-12-01');
    expect(daysAway(save, '2026-12-11')).toBe(10);
    save.records.push({ ...save.records[0]!, startedAt: '2026-12-11T08:00:00.000Z' });
    expect(daysAway(save, '2026-12-11')).toBe(10);
    expect(daysAway(save, '2026-12-12')).toBe(1);
    // Endless practice leaves no record, but it is play too.
    expect(daysAway(perfect(3, '2026-12-01'), '2026-12-11', ['2026-12-09'])).toBe(2);
    expect(daysAway(emptySave(), '2026-12-11')).toBeNull();
  });

  it('has settled in after two levels of the path today; a review or the same level twice is not enough', () => {
    const save = perfect(3, '2026-12-01');
    const today = '2026-12-11';
    const add = (i: number, mode?: { kind: 'review'; command: string }) => save.records.push({ ...save.records[i]!, startedAt: `${today}T08:00:00.000Z`, ...(mode ? { mode } : {}) });
    expect(settledIn(LEVELS, save, today)).toBe(false);
    add(0, { kind: 'review', command: 'x' });
    add(1);
    add(1);
    expect(settledIn(LEVELS, save, today)).toBe(false);
    add(2);
    expect(settledIn(LEVELS, save, today)).toBe(true);
  });

  it('names the last commands learned', () => {
    const save = perfect(AT, '2026-12-01');
    expect(lastLearned(LEVELS, save)).toEqual(['@@', 'v', 'V']);
  });

  it('offers forgotten commands even to a player who never missed one, what the next level needs first', () => {
    const save = perfect(AT, '2026-10-01');
    const open = LEVELS.slice(0, AT + 1);
    const next = LEVELS[AT]!;
    expect(reviewQueue(save, open, levelById, '2026-10-05')).toEqual([]);
    expect(reviewQueue(save, open, levelById, '2026-10-05', { daysAway: 4, next })).toEqual([]);
    const queue = reviewQueue(save, open, levelById, '2026-12-01', { daysAway: 61, next });
    expect(queue).toHaveLength(REVIEWS_A_DAY);
    const needed = splitCommands(next.recommended.keys).flatMap((c) => c.parts);
    for (const item of queue) {
      expect(needed).toContain(item.command);
      expect(item.reason).toEqual({ kind: 'rusty', daysSince: 61 });
      expect(save.best[item.levelId]).toBeDefined();
    }
  });
});

describe('reviews of a day', () => {
  it('can be finished: a done review does not make room for another', () => {
    const back = { daysAway: 61, next: LEVELS[AT]! };
    let save = perfect(AT, '2026-10-01');
    for (let left = REVIEWS_A_DAY; left > 0; left--) {
      const queue = reviewQueue(save, LEVELS.slice(0, AT + 1), levelById, '2026-12-01', back);
      expect(queue).toHaveLength(left);
      save = setReviewCard(save, queue[0]!.command, { box: 0, due: '2026-12-02', last: `2026-12-01T10:0${left}:00.000Z` });
    }
    expect(reviewQueue(save, LEVELS.slice(0, AT + 1), levelById, '2026-12-01', back)).toEqual([]);
    expect(reviewQueue(save, LEVELS.slice(0, AT + 1), levelById, '2026-12-02')).toHaveLength(REVIEWS_A_DAY);
  });

  it('are not from memory on the day of the return, and are again the day after (stage 149)', () => {
    const back = { daysAway: 61, next: LEVELS[AT]! };
    let save = perfect(AT, '2026-10-01');
    for (const command of ['x', 'dd', 'f', 'w', 'p']) save = setReviewCard(save, command, { box: 3, due: '2026-10-15', last: '2026-10-01T10:00:00.000Z' });
    const open = LEVELS.slice(0, AT + 1);
    const warmUp = reviewQueue(save, open, levelById, '2026-12-01', back, 99).filter((i) => i.reason.kind === 'due');
    expect(warmUp.length).toBeGreaterThan(2);
    for (const i of warmUp) expect([i.command, i.blind, levelById(i.levelId)?.newCommands.length === 0]).toEqual([i.command, undefined, false]);
    expect(reviewQueue(save, open, levelById, '2026-12-02', null, 99).some((i) => i.blind)).toBe(true);
  });

  it('go back to the level that teaches the command, rather than a long one that only uses it', () => {
    const level = levelById('repeat-find')!;
    const save = perfect(40, '2026-12-01');
    const slow = save.records.find((r) => r.levelId === level.id)!;
    slow.keys = Array.from({ length: 20 }, (_, t) => ({ key: 'l', t }));
    slow.totalKeys = 20;
    const items = reviewQueue(save, LEVELS.slice(0, 41), levelById, '2026-12-02').filter((i) => i.levelId === level.id);
    // One item for the level, although it teaches both.
    expect(items).toHaveLength(1);
    expect([';', ',']).toContain(items[0]!.command);
  });
});
