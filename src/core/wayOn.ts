import { splitCommands } from './commands';
import { goalProgress, textEquals } from './goals';
import { samePos, type Frame } from './motions';
import { solveShortest } from './solver';
import type { Key, Level } from './types';

/** The keys that finish a level from where the player is, or `restart`: start over, then press them all. */
export interface WayOn {
  restart: boolean;
  keys: Key[];
}

/** How many `u` it may take before starting over is simpler. */
const MAX_UNDO = 3;
/** Walking to another place on the page: longer paths are no help. */
const MAX_WALK = 8;

/**
 * Join the recommended path again from where the player is: at once, after a walk, or after Esc and a few `u`.
 * Every answer has been played to the end first (`record` runs keys through a real editor), so it always works.
 */
export function wayOn(level: Level, played: readonly Key[], record: (keys: readonly Key[]) => Frame[]): WayOn {
  const path = level.recommended.keys;
  const goals = level.kind === 'move' ? level.goals.length : 1;
  const onPath = record(path);
  const pathDone = goalProgress(level, onPath);
  /** The keys after `played` up to the one that finishes the level, or null. */
  const finish = (more: readonly Key[]): Key[] | null => {
    const end = goalProgress(level, record([...played, ...more])).indexOf(goals);
    return end > played.length ? more.slice(0, end - played.length) : null;
  };
  const uses = splitCommands(played);
  const last = played.at(-1);
  /** The player has typed a part of a command, like the d of dd. */
  const waiting = last !== undefined && last !== '<Esc>' && last !== '<CR>' && uses.at(-1)?.to !== played.length;
  // Half of a command looks the same as none: == after one = is a different command. Whole commands come first, unless one has been begun.
  const inside = new Set(splitCommands(path).flatMap(({ from, to }) => path.slice(from + 1, to).map((_, n) => from + 1 + n)).filter((i) => onPath[i]!.mode === 'normal'));

  const repairs: Key[][] = [[], ['<Esc>']];
  if (level.allowed.includes('u')) for (let n = 1; n <= MAX_UNDO; n++) repairs.push(Array(n).fill('u'), ['<Esc>', ...Array<Key>(n).fill('u')]);

  for (const repair of repairs) {
    const frames = record([...played, ...repair]);
    const now = frames.at(-1)!;
    const done = goalProgress(level, frames).at(-1)!;
    // Only a repair that gets back to Normal mode helps.
    if (repair.length > 0 && now.mode !== 'normal') continue;
    const joins = onPath
      .map((f, i) => ({ f, i }))
      .filter(({ f, i }) => i < path.length && pathDone[i] === done && f.mode === now.mode && f.prompt === now.prompt && f.clipboard === now.clipboard && textEquals(f.text, now.text))
      .reverse()
      .sort((a, b) => (Number(inside.has(a.i)) - Number(inside.has(b.i))) * (waiting && repair.length === 0 ? -1 : 1));
    for (const { i } of joins.filter(({ f }) => samePos(f.cursor, now.cursor))) {
      const keys = finish([...repair, ...path.slice(i)]);
      if (keys) return { restart: false, keys };
    }
    if (now.mode !== 'normal' || (waiting && repair.length === 0)) continue;
    const walks = joins
      .filter(({ i }) => !inside.has(i))
      .map(({ f, i }) => ({ i, walk: solveShortest(now.text, now.cursor, [f.cursor], level.allowed, { maxCost: MAX_WALK, maxStates: 20_000 })?.keys }))
      .filter((w): w is { i: number; walk: Key[] } => !!w.walk)
      .sort((a, b) => a.walk.length + path.length - a.i - (b.walk.length + path.length - b.i));
    for (const { i, walk } of walks.slice(0, 6)) {
      const keys = finish([...repair, ...walk, ...path.slice(i)]);
      if (keys) return { restart: false, keys };
    }
  }
  return { restart: true, keys: [...path] };
}
