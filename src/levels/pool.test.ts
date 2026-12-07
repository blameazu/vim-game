import { describe } from 'vitest';
import { DAILY_POOL, TASKS } from './index';
import { checkLevel } from './checkLevel';

describe('daily pool and real tasks', () => {
  for (const level of [...DAILY_POOL, ...TASKS]) checkLevel(level);
});
