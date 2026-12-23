import type { Level, Pos } from './types';
import type { Frame } from './motions';
import { samePos } from './pos';

export function textEquals(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((l, i) => l === b[i]);
}

/** Is an edit level finished in this frame? */
export function editDone(level: Level & { kind: 'edit' }, frame: Frame): boolean {
  if (!textEquals(frame.text, level.target)) return false;
  return level.requireWq ? !!frame.wq : frame.mode === 'normal';
}

/**
 * Goals reached after each frame. Move levels: the cursor lands on each target
 * in order. Edit levels: one goal, the target text in Normal mode (or `:wq`).
 */
export function goalProgress(level: Level, frames: readonly Frame[]): number[] {
  if (level.kind === 'edit') {
    let done = 0;
    return frames.map((f, i) => (done = done || (i > 0 && editDone(level, f)) ? 1 : 0));
  }
  let done = 0;
  return frames.map((f, i) => {
    if (i > 0 && done < level.goals.length && f.mode !== 'prompt' && samePos(f.cursor, level.goals[done]!)) done++;
    return done;
  });
}

/** The target to show at a place, or -1. A place can be a target more than once: then the next one to reach there counts, or the last done one. */
export function goalAt(goals: readonly Pos[], p: Pos, done: number): number {
  let found = -1;
  for (let i = 0; i < goals.length; i++) {
    if (!samePos(goals[i]!, p)) continue;
    found = i;
    if (i >= done) break;
  }
  return found;
}
