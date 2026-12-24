import { LEVELS } from '../levels/outline';
import type { Key } from '../core/types';

let taught: Map<Key, number> | null = null;

/** The chapter that teaches a command first, by its name in the allowed list (numbers are "1-9"). */
export function chapterOf(command: Key): number | undefined {
  if (!taught) {
    taught = new Map();
    for (const l of LEVELS) for (const c of l.newCommands) for (const name of c.keys.split(' ')) if (!taught.has(name)) taught.set(name, l.chapter);
  }
  return taught.get(command);
}
