import { codeSpans } from './codeText';
import type { Level, Localized } from './types';

/**
 * A level as a review from memory shows it: the same text and goal, without the words that say which
 * command it takes. A level that teaches something is all about its command, so its title and mission are
 * replaced; any other level only loses the lines that name the command.
 */
export function fromMemory(level: Level, command: string, title: Localized, mission: Localized): Level {
  if (level.newCommands.length > 0) return { ...level, title, intro: [mission], newCommands: [] };
  return { ...level, intro: level.intro.filter((line) => !names(line.en, command)) };
}

/** The text shows the command between backticks, alone or at the start of a longer one: `;`, `da"`. */
const names = (text: string, command: string): boolean => codeSpans(text).some((code) => code.includes(command));
