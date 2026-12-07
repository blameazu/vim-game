import type { Level } from '../core/types';
import { STAGE1_LEVELS } from './stage1';

export const LEVELS: readonly Level[] = STAGE1_LEVELS;

export function levelById(id: string): Level | undefined {
  return LEVELS.find((l) => l.id === id);
}

export function nextLevel(id: string): Level | undefined {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 ? LEVELS[i + 1] : undefined;
}
