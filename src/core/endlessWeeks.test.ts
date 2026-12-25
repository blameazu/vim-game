import { describe, expect, it } from 'vitest';
import { emptyEndless, readEndless, WEEKS, type EndlessData } from './endlessData';
import { addRound, type Round } from './endless';
import { recordWeek, speedTrend, weekOf } from './endlessWeeks';
import { combine } from './endlessSync';

const round = (uses: string[], focus = uses[0]!): Round => ({ text: ['x'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 1 }, best: ['l', 'l'], uses, focus });
const day = (week: string, i: number) => new Date(Date.parse(`${week}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);

/** A week of rounds: each move played `n` times at its ms per key. */
function playWeek(d: EndlessData, week: string, speeds: Record<string, number>, n = 4): EndlessData {
  let i = 0;
  for (const [c, t] of Object.entries(speeds)) for (let k = 0; k < n; k++) d = addRound(d, round([c]), { used: 2, ms: t * 2 }, day(week, i++ % 7)).data;
  return d;
}

describe('speed over weeks (stage 125)', () => {
  it('a week starts on Monday', () => {
    expect(weekOf('2026-12-24')).toBe('2026-12-21');
    expect(weekOf('2026-12-21')).toBe('2026-12-21');
    expect(weekOf('2026-12-27')).toBe('2026-12-21');
    expect(weekOf('2026-12-28')).toBe('2026-12-28');
  });

  it('keeps the sum and the count per move, a long pause counted as 4 s a key, and only the last weeks', () => {
    let w: EndlessData['weeks'] = {};
    w = recordWeek(w, '2026-12-24', 'move', ['w', 'b', 'w'], 500);
    w = recordWeek(w, '2026-12-25', 'move', ['w'], 60_000);
    expect(w['2026-12-21']!.m).toEqual({ w: [4500, 2], b: [500, 1] });
    for (let i = 0; i < WEEKS + 3; i++) w = recordWeek(w, day('2027-01-04', i * 7), 'edit', ['x'], 300);
    expect(Object.keys(w)).toHaveLength(WEEKS);
  });

  it('says nothing with one week, and how much faster on the same moves after more', () => {
    let d = playWeek(emptyEndless(), '2027-01-04', { h: 600, j: 600, k: 600 });
    expect(speedTrend(d, 'move').change).toBeNull();
    expect(speedTrend(d, 'move').points).toHaveLength(1);
    d = playWeek(d, '2027-01-11', { h: 500, j: 500, k: 500 });
    expect(speedTrend(d, 'move').change).toBe(20);
  });

  it('a newly opened, slower move does not look like getting slower', () => {
    let d = playWeek(emptyEndless(), '2027-01-04', { h: 600, j: 600, k: 600 });
    // The old moves got faster; a new move, much slower, takes a third of the rounds.
    d = playWeek(d, '2027-01-11', { h: 500, j: 500, k: 500, F: 1500 }, 4);
    const t = speedTrend(d, 'move');
    expect(t.change).toBe(20);
    // In its second week it joins: it got faster too, and so does the whole.
    d = playWeek(d, '2027-01-18', { h: 500, j: 500, k: 500, F: 1000 });
    expect(speedTrend(d, 'move').change).toBe(20);
    d = playWeek(d, '2027-01-25', { h: 400, j: 400, k: 400, F: 800 });
    expect(speedTrend(d, 'move').change).toBe(50);
  });

  it('a week with too few rounds or too few moves in common does not move the line', () => {
    let d = playWeek(emptyEndless(), '2027-01-04', { h: 600, j: 600, k: 600 });
    d = playWeek(d, '2027-01-11', { h: 300 }, 3);
    expect(speedTrend(d, 'move').points).toHaveLength(1);
    d = playWeek(d, '2027-01-18', { w: 300, b: 300, e: 300 });
    const t = speedTrend(d, 'move');
    expect(t.points.at(-1)).toMatchObject({ compared: false, speed: 1 });
    expect(t.change).toBe(0);
  });

  it('a week from a clock that was ahead is not the answer', () => {
    let d = playWeek(emptyEndless(), '2027-01-04', { h: 600, j: 600, k: 600 });
    d = playWeek(d, '2027-01-11', { h: 500, j: 500, k: 500 });
    d = playWeek(d, '2028-06-05', { h: 1500, j: 1500, k: 1500 });
    const t = speedTrend(d, 'move', '2027-01-15');
    expect(t.points.map((p) => p.week)).toEqual(['2027-01-04', '2027-01-11']);
    expect(t.change).toBe(20);
  });

  it('is read back, survives a save without it, and adds up across devices', () => {
    const a = playWeek(emptyEndless(), '2027-01-04', { h: 600, j: 600, k: 600 });
    expect(readEndless(JSON.parse(JSON.stringify(a))).weeks).toEqual(a.weeks);
    const { weeks: _gone, ...old } = a;
    expect(readEndless(JSON.parse(JSON.stringify(old))).weeks).toEqual({});
    const b = playWeek(emptyEndless(), '2027-01-04', { h: 400 });
    expect(combine([a, b]).weeks['2027-01-04']!.m!.h).toEqual([600 * 4 + 400 * 4, 8]);
  });
});
