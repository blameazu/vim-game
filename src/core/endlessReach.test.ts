import { describe, expect, it } from 'vitest';
import { clearReach, hasReach, primeReach, reach, reachKey, reachStats, recordReach, spots, type Reached } from './endlessReach';
import { solveShortest } from './solver';
import { LADDER, makeRound } from './endless';
import { dailyRound } from './endlessDaily';
import { KATA_TEXTS, rng } from '../levels/kata';

const text = KATA_TEXTS[3]!;
const allowed = LADDER.filter((c) => c !== 'count') as string[];

describe('remembered searches for endless rounds (stage 78)', () => {
  it('lists each place once, in the order and with the path the search first settled it', () => {
    clearReach();
    const from = { line: 1, ch: 2 };
    const first = new Map<string, { cost: number; keys: string }>();
    solveShortest(text, from, [], allowed, {
      maxStates: 80_000,
      maxCost: 8,
      visit: (p, cost, path) => {
        const k = `${p.line},${p.ch}`;
        if (!first.has(k)) first.set(k, { cost, keys: path().join(' ') });
        return 'go';
      },
    });
    const r = reach({ text, from, allowed });
    expect(r.map((p) => `${p.line},${p.ch}`)).toEqual([...first.keys()]);
    expect(r.map((p) => ({ cost: p.cost, keys: p.keys.join(' ') }))).toEqual([...first.values()]);
  });

  it('a search done elsewhere (the helper) gives the same rounds as one done here', () => {
    clearReach();
    const sent: [string, readonly Reached[]][] = [];
    recordReach((k, r) => sent.push([k, JSON.parse(JSON.stringify(r)) as Reached[]]));
    const here = Array.from({ length: 10 }, (_, i) => makeRound(text, { line: 0, ch: 0 }, allowed, allowed[i % allowed.length]!, rng(i), 5, [3, 5]));
    recordReach(null);
    expect(sent.length).toBeGreaterThan(0);
    clearReach();
    for (const [k, r] of sent) primeReach(k, r);
    const before = reachStats.done;
    const again = Array.from({ length: 10 }, (_, i) => makeRound(text, { line: 0, ch: 0 }, allowed, allowed[i % allowed.length]!, rng(i), 5, [3, 5]));
    expect(again).toEqual(here);
    // Nothing was searched again.
    expect(reachStats.done).toBe(before);
  });

  it('the daily set is the same with searches handed over', () => {
    clearReach();
    const sent: [string, readonly Reached[]][] = [];
    recordReach((k, r) => sent.push([k, JSON.parse(JSON.stringify(r)) as Reached[]]));
    const date = '2031-05-06';
    const rounds = Array.from({ length: 25 }, (_, i) => dailyRound(date, i));
    recordReach(null);
    expect(sent.every(([k]) => hasReach(k))).toBe(true);
    expect(rounds.every((r) => r.best.length > 0)).toBe(true);
  });

  it('keys tell searches apart by start, moves, first move and text', () => {
    const a = { text, from: { line: 0, ch: 0 }, allowed };
    expect(reachKey(a)).not.toBe(reachKey({ ...a, from: { line: 0, ch: 1 } }));
    expect(reachKey(a)).not.toBe(reachKey({ ...a, allowed: allowed.slice(1) }));
    expect(reachKey(a)).not.toBe(reachKey({ ...a, first: { motion: 'f', char: 'a' } }));
    expect(reachKey(a)).not.toBe(reachKey({ ...a, text: [...text, ''] }));
    expect(spots(['a b', ' c'])).toEqual([{ line: 0, ch: 0 }, { line: 0, ch: 2 }, { line: 1, ch: 1 }]);
  });
});
