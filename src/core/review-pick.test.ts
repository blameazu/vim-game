import { describe, expect, it } from 'vitest';
import { missedForEndless, practiceLevels } from './review';
import { LEVELS } from '../levels';

describe('practice level for a missed command (stage 31)', () => {
  it('prefers the level that teaches the command', () => {
    for (const command of ['b', 'f', '$', 'e', 'c', 'dd']) {
      const first = practiceLevels(LEVELS, command)[0]!;
      expect(first.newCommands.some((c) => c.keys.split(' ').includes(command)), `${command}: ${first.id}`).toBe(true);
    }
  });
  it('still offers a level for commands no level teaches by name', () => {
    expect(practiceLevels(LEVELS, 'l').length).toBeGreaterThan(0);
  });
});

describe('left out on the path, in endless names (stage 135)', () => {
  it('maps to endless rounds and drops what endless has none for', () => {
    const m = missedForEndless(new Map([['w', '2027-01-02'], ['d', '2027-01-03'], [':g', '2027-01-04']]));
    expect(m.get('w')).toBe('2027-01-02');
    expect([...m.keys()].includes(':g')).toBe(false);
  });
});
