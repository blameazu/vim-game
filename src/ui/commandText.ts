import type { Localized } from '../core/types';
import { LEVELS } from '../levels/outline';
import { loc, strings } from '../i18n';

/** What a command does, in the words of the level that teaches it ('' when none does). */
const TEXT = new Map<string, Localized>();
for (const l of LEVELS) for (const c of l.newCommands) {
  const k = c.keys === '1-9' ? 'count' : c.keys;
  if (!TEXT.has(k)) TEXT.set(k, c.description);
}

export function commandText(cmd: string): string {
  const d = TEXT.get(cmd);
  return d ? loc(d) : '';
}

/** The same for endless practice, where an edit move is a whole edit (`dw`). */
export const endlessText = (cmd: string): string => strings.endless.editSkills[cmd] ?? commandText(cmd);
