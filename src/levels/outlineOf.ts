import type { Level, LevelInfo } from '../core/types';
import { ZH_LEVELS } from '../i18n/zh-TW-levels';
import * as whole from './index';

/** A level without its text, target, mission and hints. */
export const outlineOf = ({ id, version, chapter, kind, title, newCommands, allowed, unlockAfter, stop, par, recommended }: Level): LevelInfo => ({
  id,
  version,
  chapter,
  kind,
  title,
  newCommands,
  allowed,
  ...(unlockAfter === undefined ? {} : { unlockAfter }),
  ...(stop === undefined ? {} : { stop }),
  ...(par === undefined ? {} : { par }),
  recommended: { keys: recommended.keys },
});

export const outlines = (): Record<'LEVELS' | 'DAILY_BEGINNER' | 'DAILY_ADVANCED' | 'TASKS', LevelInfo[]> => ({
  LEVELS: whole.LEVELS.map(outlineOf),
  DAILY_BEGINNER: whole.DAILY_BEGINNER.map(outlineOf),
  DAILY_ADVANCED: whole.DAILY_ADVANCED.map(outlineOf),
  TASKS: whole.TASKS.map(outlineOf),
});

/** The Chinese for the texts in the outlines, as a module for the built game (src/i18n/zh-TW-outline.ts). */
export function chineseOutlineModule(): string {
  const texts = Object.values(outlines()).flatMap((levels) => levels.flatMap((l) => [l.title.en, ...l.newCommands.map((c) => c.description.en)]));
  return `export const ZH_OUTLINE = ${JSON.stringify(Object.fromEntries([...new Set(texts)].flatMap((t) => (ZH_LEVELS[t] ? [[t, ZH_LEVELS[t]]] : []))))};`;
}

/** The same as a module for the built game (vite.config.ts). Many levels allow the same commands, so those lists are written once. */
export function outlineModule(): string {
  const lists: string[][] = [];
  const at = new Map<string, number>();
  const short = JSON.stringify(outlines(), (key, value) => {
    if (key !== 'allowed') return value as unknown;
    const list = JSON.stringify(value);
    if (!at.has(list)) at.set(list, lists.push(value as string[]) - 1);
    return at.get(list);
  });
  return `const lists = ${JSON.stringify(lists)};
export const OUTLINES = JSON.parse(${JSON.stringify(short)}, (key, value) => (key === 'allowed' ? lists[value] : value));`;
}
