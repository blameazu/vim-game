import { parseKeys } from './keys';
import { splitCommands } from './commands';
import type { CommandIntro, LevelInfo } from './types';

export interface FoundCommand {
  command: CommandIntro;
  level: LevelInfo;
}

/** "ctrl-r", "Ctrl+R" and "^r" as the game writes them: <C-r>. */
const ctrlName = (q: string): string => q.replace(/(?:ctrl[ +-]?|\^(?=[a-z]$)|<c-)([a-z])>?/gi, (_, k: string) => `<C-${k.toLowerCase()}>`);

/**
 * The levels that teach what someone typed: a command (`dd`), a word from its description, or a
 * whole key sequence (`ci"`), which gives each of its parts. Letters keep their case in commands:
 * `y` and `Y` are two of them. What a command does counts before when to `use` it.
 */
export function findCommand(levels: readonly LevelInfo[], query: string, words: (l: LevelInfo, c: CommandIntro) => string, use: (c: CommandIntro) => string = () => ''): FoundCommand[] {
  const q = query.trim();
  if (!q) return [];
  const all = levels.flatMap((level) => level.newCommands.map((command) => ({ command, level })));
  const named = (name: string) => all.filter((f) => f.command.keys.split(' ').includes(name));
  const exact = named(ctrlName(q));
  if (exact.length > 0) return exact;
  let parts: FoundCommand[][] = [];
  try {
    parts = splitCommands(parseKeys(ctrlName(q))).flatMap((c) => c.parts.map((p) => named(p === 'count' ? '1-9' : p)));
  } catch {
    // Not a key sequence, for example a lone <.
  }
  const sequence = parts.length > 0 && parts.every((p) => p.length > 0) ? parts.flat() : [];
  // A few letters are more likely keys (ciw), a longer text is a word (paste).
  if (sequence.length > 0 && q.length <= 3) return [...new Set(sequence)];
  const text = q.toLowerCase();
  const described = all.filter((f) => f.command.keys.startsWith(q) || words(f.level, f.command).toLowerCase().includes(text));
  const useful = all.filter((f) => !described.includes(f) && use(f.command).toLowerCase().includes(text));
  return described.length + useful.length > 0 ? [...described, ...useful] : [...new Set(sequence)];
}
