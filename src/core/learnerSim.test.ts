import { describe, expect, it } from 'vitest';
import { LEARNERS, POLICIES, chooseForTest, learnMonth } from './learnerSim';
import { addRound, emptyEndless, pickFocus, type Round } from './endless';
import { rng } from '../levels/kata';

describe('simulated learners who forget (stage 99)', () => {
  it("the sim's 'current' rule chooses exactly as the game does", () => {
    let d = { ...emptyEndless(), open: 12 };
    const r = rng(5);
    for (let i = 0; i < 300; i++) {
      const c = pickFocus(d, rng(i), 'move', '2027-01-10');
      expect(chooseForTest(d, POLICIES[0]!, rng(i), '2027-01-10')).toBe(c);
      const round: Round = { text: ['x'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 1 }, best: ['l', 'l', 'l'], uses: [c], focus: c };
      d = addRound(d, round, { used: 3 + Math.floor(r() * 3), ms: 900 + r() * 2000 }, `2027-01-0${1 + (i % 9)}`).data;
    }
  });

  it('a month of practice makes every learner more accurate and faster, and the same seed gives the same month', () => {
    for (const l of LEARNERS) {
      const a = learnMonth(l, POLICIES[0]!, 28, 3);
      expect(a.weeks.at(-1)!.accuracy, l.name).toBeGreaterThan(a.weeks[0]!.accuracy);
      expect(a.weeks.at(-1)!.kpm, l.name).toBeGreaterThan(a.weeks[0]!.kpm);
      // A week without practice loses some.
      expect(a.afterBreak.accuracy).toBeLessThanOrEqual(a.weeks.at(-1)!.accuracy);
      expect(learnMonth(l, POLICIES[0]!, 28, 3)).toEqual(a);
    }
  });

  it('the same rounds spread over more days are remembered better', () => {
    const base = LEARNERS[0]!;
    const month = (days: readonly number[], rounds: number) =>
      Array.from({ length: 20 }, (_, s) => learnMonth({ ...base, days, rounds }, POLICIES[0]!, 28, s + 1).afterBreak.accuracy).reduce((a, b) => a + b, 0);
    expect(month([0, 1, 2, 3, 4, 5, 6], 20)).toBeGreaterThan(month([0], 140));
  });
});
