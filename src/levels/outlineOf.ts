import type { Level, LevelInfo } from '../core/types';
import { shortKey } from '../i18n/shortKey';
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

/** The texts in the outlines that have a Chinese one. */
const outlineTexts = (): Set<string> =>
  new Set(Object.values(outlines()).flatMap((levels) => levels.flatMap((l) => [l.title.en, ...l.newCommands.map((c) => c.description.en)])).filter((t) => ZH_LEVELS[t]));

/** The Chinese for them, as a module for the built game (src/i18n/zh-TW-outline.ts). */
export const chineseOutlineModule = (): string => `export const ZH_OUTLINE = ${JSON.stringify(Object.fromEntries([...outlineTexts()].map((t) => [t, ZH_LEVELS[t]])))};`;

/** All the other Chinese level texts, by the short key of the English one: the texts themselves were half of the file. */
export function chineseLevelsModule(): string {
  const known = outlineTexts();
  const rest: Record<string, string> = {};
  for (const [en, zh] of Object.entries(ZH_LEVELS)) {
    if (known.has(en)) continue;
    const key = shortKey(en);
    if (rest[key] !== undefined || known.has(key)) throw new Error(`Two level texts have the short key ${key}: change a word in "${en}".`);
    rest[key] = zh;
  }
  return `export const ZH_LEVELS = ${JSON.stringify(rest)};`;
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
