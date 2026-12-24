import { splitCommands } from './commands';
import type { EditLevel, Key, Way } from './types';

/** Moving about, typing and undoing say nothing about which way the player chose. */
const COMMON = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '^', '$', 'f', 'F', 't', 'T', ';', ',', 'gg', 'G', '{', '}', '+', '-', 'count', 'i', 'a', 'A', 'I', 'u', '<Esc>', '<C-r>']);

const toolsOf = (keys: readonly Key[]): Set<string> => new Set(splitCommands(keys).flatMap((c) => c.parts).filter((p) => !COMMON.has(p)));

/** How much two sets of commands have in common, from 0 to 1. */
function likeness(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const shared = [...a].filter((x) => b.has(x)).length;
  return shared / Math.max(1, a.size + b.size - shared);
}

/** Below this the player went a way of their own. */
const ALIKE = 0.6;

/** The other sensible way the player went, or null when it was more like the recommended one, or like none. */
export function wayTaken(level: Pick<EditLevel, 'recommended' | 'ways'>, played: readonly Key[]): Way | null {
  const used = toolsOf(played);
  let best = likeness(used, toolsOf(level.recommended.keys));
  let taken: Way | null = null;
  for (const way of level.ways ?? []) {
    const like = likeness(used, toolsOf(way.keys));
    if (like >= ALIKE && like > best) {
      best = like;
      taken = way;
    }
  }
  return taken;
}
