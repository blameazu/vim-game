import { describe, expect, it } from 'vitest';
import { practiceLevels } from './review';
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
