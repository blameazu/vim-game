import { ZH_LEVELS } from './zh-TW-levels';

/**
 * The Chinese names of levels and commands: all the level text that home shows. In the built game vite.config.ts
 * leaves the rest out of this file; it loads with the first other screen (`loadLevelText`).
 */
export const ZH_OUTLINE: Record<string, string> = ZH_LEVELS;
