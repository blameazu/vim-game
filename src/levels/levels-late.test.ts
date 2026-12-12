import { describe } from 'vitest';
import { LEVELS } from './index';
import { checkLevel } from './checkLevel';

// chapters 13 and later (split from levels.test.ts so the slow solver checks run in parallel).
describe('level data, chapters 13 and later', () => {
  for (const level of LEVELS.filter((l) => l.chapter >= 13)) checkLevel(level);
});
