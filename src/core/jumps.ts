import type { Pos } from './types';

/**
 * Vim's jump list: what Ctrl-o and Ctrl-i walk through. A port of setpcmark, checkpcmark,
 * cleanup_jumplist and getmark_jumplist in Vim 9.1 (mark.c). The editor (src/editor/vimSetup.ts)
 * and the motion model both use it, because codemirror-vim's own list differs: it keeps both ends
 * of every jump and no single entry per line.
 */
export interface JumpList {
  readonly marks: readonly Pos[];
  /** Where Ctrl-o and Ctrl-i are in the list; marks.length when no walk has started. */
  readonly at: number;
}

export const NO_JUMPS: JumpList = { marks: [], at: 0 };
const MAX_JUMPS = 100;

/** Remember the place a jump leaves from. */
export function pushJump(list: JumpList, from: Pos): JumpList {
  const marks = [...list.marks, { line: from.line, ch: from.ch }].slice(-MAX_JUMPS);
  return { marks, at: marks.length };
}

/** Only the newest entry of each line stays. */
function cleanUp(list: JumpList): JumpList {
  const atEnd = list.at >= list.marks.length;
  const marks: Pos[] = [];
  let at = list.at;
  list.marks.forEach((m, i) => {
    if (list.at === i) at = marks.length;
    if (!list.marks.slice(i + 1).some((later) => later.line === m.line)) marks.push(m);
  });
  return { marks, at: atEnd ? marks.length : at };
}

/** Walk the list: a negative count for Ctrl-o, a positive one for Ctrl-i. `to` is null when there is nowhere to go. */
export function walkJumps(before: JumpList, cursor: Pos, count: number): { list: JumpList; to: Pos | null } {
  let list = cleanUp(before);
  if (list.at + count < 0 || list.at + count >= list.marks.length) return { list, to: null };
  if (list.at === list.marks.length) {
    // The first Ctrl-o after a jump: remember this place too, so Ctrl-i can come back to it.
    list = pushJump(list, cursor);
    list = { marks: list.marks, at: list.at - 1 };
  }
  const at = list.at + count;
  return { list: { marks: list.marks, at }, to: list.marks[at]! };
}
