import { describe, expect, it } from 'vitest';
import { DAILY_MOVES, DAILY_ROUNDS, clock, dailyRound, dailyShareText, recordDaily } from './endlessDaily';
import { emptyEndless, parseEndless } from './endlessData';
import { simulate } from './motions';

describe('daily set (stage 54)', () => {
  it('is the same set for a date, different on another, and only uses its ten moves', () => {
    const a = Array.from({ length: DAILY_ROUNDS }, (_, i) => dailyRound('2026-12-23', i));
    const again = Array.from({ length: DAILY_ROUNDS }, (_, i) => dailyRound('2026-12-23', i));
    expect(again).toEqual(a);
    const b = Array.from({ length: DAILY_ROUNDS }, (_, i) => dailyRound('2026-12-24', i).best.join(''));
    expect(b).not.toEqual(a.map((r) => r.best.join('')));
    for (const r of a) {
      expect(r.uses.every((u) => DAILY_MOVES.includes(u))).toBe(true);
      // The shortest path really reaches the goal.
      expect(simulate(r.text, r.start, r.best).at(-1)!.cursor).toEqual(r.goal);
    }
    // Every move of the ten is asked for, and later rounds are longer than the first ones.
    expect(new Set(a.map((r) => r.focus)).size).toBe(DAILY_MOVES.length);
    const avg = (rs: typeof a) => rs.reduce((n, r) => n + r.best.length, 0) / rs.length;
    expect(avg(a.slice(17))).toBeGreaterThan(avg(a.slice(0, 8)));
  });

  it('keeps the better result of a date, and reads old saves', () => {
    let d = emptyEndless();
    let r = recordDaily(d, '2026-12-23', { kpm: 300, ms: 60_000, perfect: 20 });
    expect(r.better).toBe(true);
    expect(r.before).toBeNull();
    d = r.data;
    r = recordDaily(d, '2026-12-23', { kpm: 200, ms: 90_000, perfect: 25 });
    expect(r.better).toBe(false);
    expect(r.data.dailySets['2026-12-23']!.kpm).toBe(300);
    r = recordDaily(d, '2026-12-23', { kpm: 400, ms: 45_000, perfect: 22 });
    expect(r.before!.kpm).toBe(300);
    expect(parseEndless(JSON.stringify(r.data)).dailySets).toEqual({ '2026-12-23': { kpm: 400, ms: 45_000, perfect: 22 } });
    // Before stage 54 there was none; junk is dropped.
    expect(parseEndless(JSON.stringify({ ...emptyEndless(), dailySets: undefined })).dailySets).toEqual({});
    expect(parseEndless(JSON.stringify({ ...emptyEndless(), dailySets: { x: { kpm: 1, ms: 1 }, '2026-12-01': { kpm: 'a' } } })).dailySets).toEqual({});
  });

  it('shares speed, time and rounds in five lines of five, and a link to race it', () => {
    const marks = Array.from({ length: 25 }, (_, i) => i !== 3);
    const text = dailyShareText({ date: '2026-12-23', result: { kpm: 312, ms: 112_000, perfect: 24 }, marks, url: 'https://x.test/vim-game/' });
    expect(text.split('\n')).toEqual([
      'Vim Path Coach · daily set 2026-12-23',
      '312 keys/min · 1:52 · 24/25 shortest',
      '■■■□■',
      '■■■■■',
      '■■■■■',
      '■■■■■',
      '■■■■■',
      'Beat it: https://x.test/vim-game/endless/daily?date=2026-12-23&vs=312&s=2',
    ]);
    expect(clock(59_600)).toBe('1:00');
  });
});
