import { describe } from 'vitest';
import { LEVELS } from './index';
import { checkLevel } from './checkLevel';

// chapters 4 to 12 (split from levels.test.ts so the slow solver checks run in parallel).
describe('level data, chapters 4 to 12', () => {
  for (const level of LEVELS.filter((l) => l.chapter >= 4 && l.chapter <= 12)) checkLevel(level);
});
