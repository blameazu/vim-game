import type { Level } from '../core/types';
import { STAGE1_LEVELS } from './stage1';
import { CH0 } from './ch0-survival';
import { CH1, CH2_CARET, CH3, CH4 } from './ch1-4-moves';
import { CH5, CH6, CH7, CH8 } from './ch5-8-edits';
import { CH9, CH10, CH11, CH12, CH13, CH14_EDITS, CH14_MOVES } from './ch9-12-more';
import { CH15, CH16 } from './ch15-16-new';
import { CH17, CH18, CH19, CH20 } from './ch17-20-more';
import { CH21, CH22, CH23 } from './ch21-23-tools';
import { DAILY_POOL } from './daily';
import { TASKS } from './tasks';

export { DAILY_POOL, DAILY_BEGINNER, DAILY_ADVANCED } from './daily';
export { TASKS } from './tasks';

const [hjkl, wb, e, zeroDollar, mix] = STAGE1_LEVELS as [Level, Level, Level, Level, Level];

/** Every level in play order. */
export const LEVELS: readonly Level[] = [
  ...CH0,
  hjkl,
  ...CH1,
  wb,
  e,
  zeroDollar,
  CH2_CARET,
  mix,
  ...CH3,
  ...CH4,
  ...CH5,
  ...CH6,
  ...CH7,
  ...CH8,
  ...CH9,
  ...CH10,
  ...CH11,
  ...CH12,
  ...CH13,
  ...CH14_MOVES,
  ...CH14_EDITS,
  ...CH15,
  ...CH16,
  ...CH17,
  ...CH18,
  ...CH19,
  ...CH20,
  ...CH21,
  ...CH22,
  ...CH23,
];

/** Every playable level: the main path, the daily pool and the real tasks. */
export const ALL_LEVELS: readonly Level[] = [...LEVELS, ...DAILY_POOL, ...TASKS];

const BY_ID = new Map(ALL_LEVELS.map((l) => [l.id, l]));

export function levelById(id: string): Level | undefined {
  return BY_ID.get(id);
}

export function nextLevel(id: string): Level | undefined {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 ? LEVELS[i + 1] : undefined;
}
