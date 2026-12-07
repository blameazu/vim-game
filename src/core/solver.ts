import { applyKey, initialCursor, samePos, type CursorState } from './motions';
import type { Key, Level, Pos } from './types';

export interface Solution {
  keys: Key[];
  length: number;
}

const STICKY = new Set(['lines', 'eol']);

/** lastHPos only matters right after j/k/$, so other states can share a key. */
function stateKey(s: CursorState, goal: number): string {
  const sticky = STICKY.has(s.lastMotion) ? String(s.lastHPos) : '-';
  return `${s.line},${s.ch},${sticky},${goal}`;
}

/**
 * Breadth-first search over (line, ch, remembered column, goal index).
 * Every key costs 1 and only single-key motion commands are searched, so the
 * first solution found is a proven shortest solution for those commands.
 */
export function solveShortest(
  lines: readonly string[],
  start: Pos,
  goals: readonly Pos[],
  commands: readonly Key[],
  maxStates = 500_000,
): Solution | null {
  if (goals.length === 0) return { keys: [], length: 0 };
  const startState = initialCursor(start);
  const queue: { s: CursorState; goal: number }[] = [{ s: startState, goal: 0 }];
  const parent = new Map<string, { prev: string; key: Key } | null>();
  const startKey = stateKey(startState, 0);
  parent.set(startKey, null);
  const keyOf: string[] = [startKey];

  for (let head = 0; head < queue.length; head++) {
    const { s, goal } = queue[head]!;
    const curKey = keyOf[head]!;
    for (const k of commands) {
      const ns = applyKey(lines, s, k);
      let ng = goal;
      if (samePos(ns, goals[goal]!)) ng++;
      const nk = stateKey(ns, ng);
      if (parent.has(nk)) continue;
      parent.set(nk, { prev: curKey, key: k });
      if (ng === goals.length) {
        const keys: Key[] = [];
        let at: string | undefined = nk;
        while (at !== undefined) {
          const p = parent.get(at);
          if (!p) break;
          keys.push(p.key);
          at = p.prev;
        }
        keys.reverse();
        return { keys, length: keys.length };
      }
      if (parent.size > maxStates) return null;
      queue.push({ s: ns, goal: ng });
      keyOf.push(nk);
    }
  }
  return null;
}

/** Single-key motion commands in a level's allowed list (what the solver may use). */
export function solverCommands(level: Level): Key[] {
  return level.allowed.filter((c) => ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$'].includes(c));
}

export function solveLevel(level: Level): Solution | null {
  return solveShortest(level.text, level.start, level.goals, solverCommands(level));
}
