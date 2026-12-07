import type { Level } from '../core/types';
import { STAGE1_LEVELS } from './stage1';
import { CH0 } from './ch0-survival';
import { CH1, CH2_CARET, CH3, CH4 } from './ch1-4-moves';
import { CH5, CH6, CH7, CH8 } from './ch5-8-edits';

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
];

export function levelById(id: string): Level | undefined {
  return LEVELS.find((l) => l.id === id);
}

export function nextLevel(id: string): Level | undefined {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 ? LEVELS[i + 1] : undefined;
}
