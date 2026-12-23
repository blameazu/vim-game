import { describe, expect, it } from 'vitest';
import { MIN_TIMED, measure, paceTip, setAdvice, timingOf, type RoundTiming } from './endlessPace';
import { PROFILES, simulate } from './endlessSim';

/** A round: wait `think`, then keys `every` ms apart, with an extra stop of `stop` ms after the second key. */
const round = (think: number, every: number, keys = 4, stop = 0) => {
  const times = [think];
  for (let i = 1; i < keys; i++) times.push(times[i - 1]! + every + (i === 2 ? stop : 0));
  return timingOf(times)!;
};
const set = (n: number, make: (i: number) => RoundTiming) => Array.from({ length: n }, (_, i) => make(i));

describe('where the time goes (stage 70)', () => {
  it('splits a round into looking, stops and keys', () => {
    expect(timingOf([])).toBeNull();
    expect(timingOf([1500, 1700, 3200, 3400])).toEqual({ think: 1500, pauses: [1500], gaps: [200, 200] });
    // A look away from the page counts as at most 6 s.
    expect(timingOf([60_000])!.think).toBe(6000);
  });

  it('names the cause that costs most', () => {
    expect(paceTip(set(20, () => round(3000, 180)), 'move')).toMatchObject({ kind: 'think', ms: 3000 });
    expect(paceTip(set(20, () => round(600, 180, 5, 1600)), 'move')).toMatchObject({ kind: 'pause' });
    expect(paceTip(set(20, () => round(700, 600)), 'move')).toMatchObject({ kind: 'keys', ms: 600 });
  });

  it('says nothing when the data is thin, nothing costs much, or two causes are close', () => {
    expect(paceTip(set(MIN_TIMED - 1, () => round(3000, 180)), 'move')).toBeNull();
    expect(paceTip(set(20, () => round(800, 180)), 'move')).toBeNull();
    // About as much lost looking as typing.
    expect(paceTip(set(20, () => round(2200, 620, 4)), 'move')).toBeNull();
  });

  it('edit rounds allow longer to read the target', () => {
    expect(paceTip(set(20, () => round(1400, 180)), 'move')?.kind).toBe('think');
    expect(paceTip(set(20, () => round(1400, 180)), 'edit')).toBeNull();
  });

  it('wasted keys come first; with no speed advice, the weakest move', () => {
    const slow = set(20, () => round(3000, 180));
    expect(setAdvice(70, 'w', slow, 'move')).toEqual({ kind: 'weakest', command: 'w' });
    expect(setAdvice(95, 'w', slow, 'move')?.kind).toBe('think');
    expect(setAdvice(95, 'w', set(20, () => round(800, 180)), 'move')).toEqual({ kind: 'weakest', command: 'w' });
    expect(setAdvice(95, null, set(5, () => round(3000, 180)), 'move')).toBeNull();
  });

  it('a practice round reports the number its advice is about', () => {
    const r = round(1200, 300, 4, 1000);
    expect(measure('think', r)).toBe(1200);
    expect(measure('pause', r)).toBe(1300);
    expect(measure('keys', r)).toBe(300);
    expect(measure('keys', timingOf([500])!)).toBeNull();
  });
});

describe('advice for simulated players (stage 70)', () => {
  const advice = (part: string, days: number, track: 'move' | 'edit') => {
    const r = simulate(PROFILES.find((p) => p.name.includes(part))!, days, 7, '2026-12-01', track);
    const n: Record<string, number> = {};
    for (const a of r.advice) n[a ?? 'none'] = (n[a ?? 'none'] ?? 0) + 1;
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]!;
    return { top: top[0], share: top[1] / r.advice.length, n };
  };
  it.each([
    ['slow beginner', 'think'],
    ['five minutes a day', 'think'],
    ['stops mid-path', 'pause'],
    ['slow fingers', 'keys'],
  ])('%s is told about %s', (who, kind) => {
    for (const track of ['move', 'edit'] as const) {
      const a = advice(who, track === 'move' ? 4 : 6, track);
      expect(a.top).toBe(kind);
      expect(a.share).toBeGreaterThanOrEqual(0.7);
      // Never the wrong speed advice: the rest is the weakest move (keys wasted early on).
      for (const other of ['think', 'pause', 'keys'].filter((k) => k !== kind)) expect(a.n[other] ?? 0).toBe(0);
    }
  }, 120_000);

  it('players with no speed problem get no speed advice', () => {
    for (const who of ['fast typist', 'never uses e']) {
      const a = advice(who, 6, 'edit');
      expect(a.n['think'] ?? 0).toBe(0);
      expect(a.n['pause'] ?? 0).toBe(0);
      expect(a.n['keys'] ?? 0).toBe(0);
    }
  }, 120_000);
});
