import { describe, expect, it } from 'vitest';
import { addDays, dailyCounts, dailyPuzzle, dailyResult, dayNumber, replayDates, shareText, utcDate } from './daily';
import { applyReview, INTERVALS, reviewedToday, reviewQueue, weaknesses } from './review';
import { solvedDailies, toPractice, topCommands, trend } from './stats';
import { addRecord, emptySave, setReviewCard, type SaveData } from './storage';
import type { Level, PlayRecord } from './types';
import { DAILY_ADVANCED, DAILY_BEGINNER, levelById } from '../levels';

const lvl = (id: string, rec: string[], version = 1): Level => ({
  kind: 'move', id, version, chapter: 3, title: { en: id }, intro: [], newCommands: [], text: ['abc def, ghi'],
  start: { line: 0, ch: 0 }, goals: [{ line: 0, ch: 4 }], allowed: ['w', 'f', 'l', '$', 'b'],
  hints: [{ en: 'a' }, { en: 'b' }], recommended: { keys: rec, reason: { en: 'r' } }, best: { keys: rec, proven: true },
});
const LV = [lvl('uses-f', ['f', 'd']), lvl('uses-w', ['w']), lvl('uses-f-long', ['l', 'f', 'd', 'l']), lvl('uses-dollar', ['$', 'b'])];
const byId = (id: string) => LV.find((l) => l.id === id);

const play = (levelId: string, keys: string[], over: Partial<PlayRecord> = {}): PlayRecord => ({
  levelId, levelVersion: 1, startedAt: '2026-12-01T10:00:00.000Z', keys: keys.map((key, t) => ({ key, t })),
  totalKeys: keys.length, stars: 1, completed: true, hintsUsed: 0, ...over,
});

describe('daily challenge', () => {
  it('uses the UTC date', () => {
    expect(utcDate(new Date('2026-12-07T23:59:59Z'))).toBe('2026-12-07');
    expect(utcDate(new Date('2026-12-08T00:00:00+09:00'))).toBe('2026-12-07');
    expect(dayNumber('1970-01-02')).toBe(1);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('gives the same puzzle all day and walks the whole pool before repeating', () => {
    const pool = DAILY_BEGINNER;
    expect(dailyPuzzle(pool, 'beginner', '2026-12-07').id).toBe(dailyPuzzle(pool, 'beginner', '2026-12-07').id);
    const days = Array.from({ length: pool.length }, (_, i) => dailyPuzzle(pool, 'beginner', addDays('2026-12-07', i)).id);
    expect(new Set(days).size).toBe(pool.length);
    expect(dailyPuzzle(pool, 'beginner', addDays('2026-12-07', pool.length)).id).toBe(days[0]);
    for (const tier of ['beginner', 'advanced'] as const) {
      const p = tier === 'beginner' ? DAILY_BEGINNER : DAILY_ADVANCED;
      expect(p).toContain(dailyPuzzle(p, tier, '1999-01-01'));
    }
  });

  it('pins the puzzle for fixed dates (changing the pool order changes everyone\'s daily)', () => {
    expect(dailyPuzzle(DAILY_BEGINNER, 'beginner', '2026-12-07').id).toMatchInlineSnapshot(`"daily-b07"`);
    expect(dailyPuzzle(DAILY_ADVANCED, 'advanced', '2026-12-07').id).toMatchInlineSnapshot(`"daily-a08"`);
  });

  it('finds the best finished play of the day and shares it without the keys', () => {
    const mode = { kind: 'daily' as const, date: '2026-12-07', tier: 'beginner' as const };
    const at = '2026-12-07T08:00:00.000Z';
    let save = emptySave();
    save = addRecord(save, play('uses-f', ['l', 'l', 'l'], { mode, stars: 2, startedAt: at }));
    save = addRecord(save, play('uses-f', ['f', 'd'], { mode, stars: 3, startedAt: at }));
    save = addRecord(save, play('uses-f', ['f'], { mode, stars: 0, completed: false }));
    save = addRecord(save, play('uses-f', ['f', 'd'], { mode: { ...mode, date: '2026-12-06' }, stars: 3 }));
    const best = dailyResult(save, '2026-12-07', 'beginner')!;
    expect(best.totalKeys).toBe(2);
    expect(dailyResult(save, '2026-12-07', 'advanced')).toBeNull();
    const text = shareText({ date: '2026-12-07', tier: 'beginner', record: best, level: LV[0]!, url: 'https://example.test/' });
    expect(text).toBe('Vim Path Coach daily 2026-12-07 (beginner)\n★★★ 2 keys · 3 stars at 2 or fewer\nhttps://example.test/');
    const hinted = shareText({ date: '2026-12-07', tier: 'beginner', record: { ...best, stars: 2, hintsUsed: 1 }, level: LV[0]!, url: 'u' });
    expect(hinted).toContain('★★☆ 2 keys (hint used)');
    expect(text).not.toMatch(/\bfd\b|f d/);
    const replay = shareText({ date: '2026-12-07', tier: 'beginner', record: { ...best, startedAt: '2026-12-09T08:00:00.000Z' }, level: LV[0]!, url: 'u' });
    expect(replay.split('\n')[0]).toBe('Vim Path Coach daily 2026-12-07 (beginner) · replay');
  });

  it('counts days done on the day, never replays, and only in positive terms', () => {
    const on = (date: string, playedAt = `${date}T12:00:00.000Z`, over: Partial<PlayRecord> = {}) =>
      play('uses-f', ['f', 'd'], { mode: { kind: 'daily', date, tier: 'beginner' }, startedAt: playedAt, ...over });
    let save = emptySave();
    expect(dailyCounts(save, '2026-12-10')).toEqual({ week: 0, run: 0 });
    for (const d of ['2026-12-01', '2026-12-07', '2026-12-08', '2026-12-09']) save = addRecord(save, on(d));
    // A replay of 12-06 played on 12-10 does not fill the gap.
    save = addRecord(save, on('2026-12-06', '2026-12-10T09:00:00.000Z'));
    // An unfinished try does not count.
    save = addRecord(save, on('2026-12-05', undefined, { completed: false }));
    // Today (12-10) not done yet: the run ending yesterday still shows.
    expect(dailyCounts(save, '2026-12-10')).toEqual({ week: 3, run: 3 });
    save = addRecord(save, on('2026-12-10'));
    expect(dailyCounts(save, '2026-12-10')).toEqual({ week: 4, run: 4 });
    expect(dailyCounts(save, '2026-12-12')).toEqual({ week: 4, run: 0 });
  });

  it('offers the last 6 days for replay, newest first', () => {
    expect(replayDates('2026-12-03')).toEqual(['2026-12-02', '2026-12-01', '2026-11-30', '2026-11-29', '2026-11-28', '2026-11-27']);
  });
});

describe('review', () => {
  const missedF = (at: string, over: Partial<PlayRecord> = {}) => play('uses-f', ['l', 'l', 'l', 'l'], { startedAt: at, ...over });

  it('finds commands the recommended path used and the player never pressed', () => {
    let save = emptySave();
    save = addRecord(save, missedF('2026-12-01T10:00:00.000Z'));
    save = addRecord(save, missedF('2026-12-02T10:00:00.000Z'));
    save = addRecord(save, play('uses-f', ['f', 'd'])); // as short as recommended: not a weakness
    save = addRecord(save, missedF('2026-12-03T10:00:00.000Z', { completed: false }));
    save = addRecord(save, missedF('2026-12-03T10:00:00.000Z', { levelVersion: 9 }));
    const w = weaknesses(save, byId);
    expect([...w.keys()]).toEqual(['f']);
    expect(w.get('f')).toMatchObject({ misses: 2, lastLevelId: 'uses-f', lastAt: '2026-12-02T10:00:00.000Z' });
  });

  it('queues missed commands first with a reason, on a different short level', () => {
    let save = addRecord(emptySave(), missedF('2026-12-01T10:00:00.000Z'));
    save = setReviewCard(save, 'w', { box: 1, due: '2026-12-05', last: '2026-12-02T10:00:00.000Z' });
    save = setReviewCard(save, 'b', { box: 2, due: '2026-12-20', last: '2026-12-02T10:00:00.000Z' });
    const q = reviewQueue(save, LV, byId, '2026-12-07');
    expect(q).toEqual([
      { command: 'f', levelId: 'uses-f-long', reason: { kind: 'missed', misses: 1, levelId: 'uses-f' } },
      { command: 'w', levelId: 'uses-w', reason: { kind: 'due', daysSince: 5, box: 1 }, blind: true },
    ]);
    // Not due yet on 12-04; b is never due before 12-20.
    expect(reviewQueue(save, LV, byId, '2026-12-04').map((i) => i.command)).toEqual(['f']);
    expect(reviewQueue(save, LV, byId, '2026-12-07', null, 1)).toHaveLength(1);
  });

  it('drops a missed command after practice until it is missed again', () => {
    let save = addRecord(emptySave(), missedF('2026-12-01T10:00:00.000Z'));
    const practice = play('uses-f-long', ['l', 'f', 'd', 'l'], { mode: { kind: 'review', command: 'f' }, stars: 3, startedAt: '2026-12-02T09:00:00.000Z' });
    save = applyReview(addRecord(save, practice), practice, new Date('2026-12-02T09:00:30Z'));
    expect(save.review.f).toEqual({ box: 0, due: '2026-12-03', last: '2026-12-02T09:00:30.000Z' });
    expect(reviewQueue(save, LV, byId, '2026-12-02')).toEqual([]);
    expect(reviewQueue(save, LV, byId, '2026-12-03')[0]?.reason.kind).toBe('due');
    save = addRecord(save, missedF('2026-12-02T12:00:00.000Z'));
    expect(reviewQueue(save, LV, byId, '2026-12-02')[0]?.reason).toEqual({ kind: 'missed', misses: 1, levelId: 'uses-f' });
  });

  it('one level that teaches two commands is one review, and a good one counts for both', () => {
    const both = levelById('till-t')!;
    const slow = play(both.id, Array(65).fill('l'), { levelVersion: both.version, stars: 1, startedAt: '2026-12-01T10:00:00.000Z' });
    let save = addRecord(emptySave(), slow);
    expect(weaknesses(save, levelById).size).toBeGreaterThan(1);
    const q = reviewQueue(save, [both], levelById, '2026-12-02');
    expect(q).toHaveLength(1);
    const good = play(both.id, [...both.recommended.keys], { levelVersion: both.version, mode: { kind: 'review', command: q[0]!.command }, stars: 3, startedAt: '2026-12-02T09:00:00.000Z' });
    save = applyReview(addRecord(save, good), good, new Date('2026-12-02T09:01:00Z'), levelById);
    expect(Object.keys(save.review).sort()).toEqual(['T', 't']);
    expect(reviewedToday(save, '2026-12-02')).toBe(1);
    expect(reviewQueue(save, [both], levelById, '2026-12-02')).toEqual([]);
    // A weak review says nothing about the other command.
    const weak = { ...good, stars: 2 };
    expect(Object.keys(applyReview(addRecord(addRecord(emptySave(), slow), weak), weak, new Date('2026-12-02T09:01:00Z'), levelById).review)).toHaveLength(1);
  });

  it('a review waits when the command went well in endless practice meanwhile', () => {
    const save = setReviewCard(emptySave(), 'w', { box: 1, due: '2026-12-05', last: '2026-12-02T10:00:00.000Z' });
    const on = (w: string, today: string) => reviewQueue(save, LV, byId, today, null, 3, { w }).map((i) => i.command);
    expect(on('2026-12-02', '2026-12-05')).toEqual(['w']);
    expect(on('2026-12-04', '2026-12-05')).toEqual([]);
    expect(on('2026-12-04', '2026-12-07')).toEqual(['w']);
  });

  it('spaces practice out after good results and starts over after a weak one', () => {
    const rec = (stars: number, hintsUsed = 0) => play('uses-f', ['f', 'd'], { mode: { kind: 'review', command: 'f' }, stars, hintsUsed });
    let save = emptySave();
    let day = '2026-12-01';
    const boxes: number[] = [];
    for (let i = 0; i < 6; i++) {
      save = applyReview(save, rec(3), new Date(`${day}T08:00:00Z`));
      boxes.push(save.review.f!.box);
      expect(save.review.f!.due).toBe(addDays(day, i < 5 ? INTERVALS[save.review.f!.box]! : 2 * INTERVALS[4]));
      day = save.review.f!.due;
    }
    expect(boxes).toEqual([0, 1, 2, 3, 4, 4]);
    save = applyReview(save, rec(2), new Date(`${day}T08:00:00Z`));
    expect(save.review.f).toMatchObject({ box: 0, due: addDays(day, 1) });
    save = applyReview(save, rec(3, 1), new Date(`${day}T09:00:00Z`));
    expect(save.review.f!.box).toBe(0);
    // Other modes and unfinished plays do not touch cards.
    expect(applyReview(save, play('uses-f', ['f']), new Date())).toBe(save);
    expect(applyReview(save, { ...rec(3), completed: false }, new Date())).toBe(save);
  });
});

describe('stats', () => {
  const save: SaveData = [
    play('uses-f', ['f', 'd'], { startedAt: '2026-12-06T10:00:00.000Z' }),
    play('uses-f', ['l', 'l', 'l', 'l'], { startedAt: '2026-12-07T10:00:00.000Z' }),
    play('uses-dollar', ['l', 'l', 'l', 'l'], { startedAt: '2026-12-07T11:00:00.000Z' }),
    play('uses-f', ['w', 'w'], { startedAt: '2026-12-07T12:00:00.000Z', completed: false }),
  ].reduce(addRecord, emptySave());

  it('counts the most used commands in finished plays', () => {
    expect(topCommands(save, 2)).toEqual([
      { command: 'l', uses: 8 },
      { command: 'f', uses: 1 },
    ]);
  });

  it('shows plays and efficiency per UTC day', () => {
    expect(trend(save, byId, '2026-12-07', 3)).toEqual([
      { date: '2026-12-05', plays: 0, efficiency: null },
      { date: '2026-12-06', plays: 1, efficiency: 100 },
      { date: '2026-12-07', plays: 2, efficiency: 50 },
    ]);
  });

  it('counts each solved daily puzzle once', () => {
    const daily = (date: string, tier: 'beginner' | 'advanced', completed = true) =>
      play('uses-f', ['f', 'd'], { mode: { kind: 'daily', date, tier }, completed });
    const s = [daily('2026-12-07', 'beginner'), daily('2026-12-07', 'beginner'), daily('2026-12-07', 'advanced'), daily('2026-12-08', 'beginner', false)]
      .reduce(addRecord, emptySave());
    expect(solvedDailies(s)).toBe(2);
  });

  it('suggests the commands missed most', () => {
    expect(toPractice(save, byId)).toEqual(['$', 'b', 'f']);
  });
});
