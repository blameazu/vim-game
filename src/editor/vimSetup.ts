import { CodeMirror } from '@replit/codemirror-vim';
import type { EditorView } from '@codemirror/view';
import { patchActions } from './vim/actions';
import { patchChangeList } from './vim/changeList';
import { patchInsertMode } from './vim/insertMode';
import { leaveMark, patchJumps, stepping } from './vim/jumpList';
import { patchKeys } from './vim/keys';
import { mapMotions, patchMotions } from './vim/motions';
import { patchOperators } from './vim/operators';
import { dropNeedlessEscapes, searchBack } from './vim/patterns';
import { patchLineCommands } from './vim/lineCommands';
import { patchPrompts } from './vim/prompts';
import { Pos, V, live, proto, viewOf } from './vim/shared';
import { patchTextObjects } from './vim/textObjects';

export { hasChanged, hasTyped, noteChange, noteTyped, noteTyping } from './vim/changeList';
export { deleteBefore } from './vim/insertMode';
export { hasJumped, moveJumps } from './vim/jumpList';
export { searchHop } from './vim/keys';
export { ASK_LABEL } from './vim/prompts';

/* eslint-disable @typescript-eslint/no-explicit-any */

let patched = false;

/** The command being run ends in a text object. */
export const textObjectRuns = (): boolean => live.textObject;
/** True while Vim itself handles a key, so a text change now is Vim's own, not typed text. */
/** The `:` command that is changing the text, :s or :d. */
export const runningEx = (): 's' | 'd' | null => live.exChange;
export const vimHandling = (): boolean => live.handling > 0;

/** Per-editor hooks that the global Vim patches call back into. */
export interface EditorHooks {
  undo: () => void;
  redo: () => void;
  wq: () => void;
}
const hooks = new WeakMap<EditorView, EditorHooks>();

export function registerHooks(view: EditorView, h: EditorHooks): void {
  hooks.set(view, h);
}

/**
 * Game-wide tweaks to the codemirror-vim emulation, applied once.
 *
 * - `j`/`k` do not move on the last/first line, like real Vim (codemirror-vim
 *   jumps to the line end/start). The motion keeps its name, so the
 *   "remember the column" logic keeps working.
 * - `}` past the last paragraph goes to the end of the document, like real Vim
 *   (codemirror-vim stops at the start of the last line).
 * - Undo uses the game's own per-command undo steps (src/editor/undo.ts), so
 *   `u` undoes one whole command, the same way no matter how fast you type.
 * - A linewise delete that reaches the last line (`dj`, `2dd`, `dG` near the
 *   end) removes those lines completely, like real Vim (codemirror-vim only
 *   handles `dd` on the last line and leaves an empty line otherwise).
 * - Backspace is repeated by `.` and macros with the rest of the typing.
 * - Ctrl-r redoes with the same steps.
 * - Ctrl-d and Ctrl-u move HALF_SCREEN lines and land on the first letter, like Vim's default
 *   (codemirror-vim measures pixels and keeps the column).
 * - Ctrl-o and Ctrl-i walk a jump list kept by Vim's rules, and `gd` exists.
 * - `g;` walks the places that were changed, and `gi` types on where typing ended, both by Vim's rules.
 * - Ctrl-u in Insert mode takes back what was typed, and `.` repeats that too.
 * - Ctrl-r in Insert mode does not stop `.` from repeating the whole command.
 * - `J` puts no space next to an empty line or before a `)`, like Vim.
 * - `it` and `at` work on HTML tags (codemirror-vim needs a language package for that).
 * - `:wq` exists and tells the level it ran.
 * - `*` on a symbol run with a dash (`->`), `/]`, and `di<` before a < > block search instead of
 *   throwing: codemirror-vim writes `\-`, `]` and `\<`, which unicode regexes reject.
 *
 * Each part has its file in src/editor/vim/. src/core/motions.ts models the same motions for the solver.
 */
export function patchVim(): void {
  if (patched) return;
  patched = true;
  // In this order: of two maps for the same keys, the later one wins.
  patchMotions();
  patchJumps();
  patchChangeList();
  mapMotions();
  patchTextObjects();
  patchInsertMode();
  patchActions();
  patchOperators();

  const commands = (CodeMirror as any).commands;
  commands.undo = (cm: any) => stepping(cm, () => hooks.get(viewOf(cm))?.undo());
  commands.redo = (cm: any) => stepping(cm, () => hooks.get(viewOf(cm))?.redo());
  // After p over a selection made backwards at the end of the text, codemirror-vim asks for a place past the end.
  const posFromIndex = proto.posFromIndex;
  proto.posFromIndex = function (this: any, offset: number) {
    return posFromIndex.call(this, Math.min(offset, viewOf(this).state.doc.length));
  };
  const getSearchCursor = proto.getSearchCursor;
  proto.getSearchCursor = function (this: any, query: RegExp, pos: unknown) {
    const source = dropNeedlessEscapes(query.source);
    const pattern = source === query.source ? query : new RegExp(source, query.flags);
    const cursor = getSearchCursor.call(this, pattern, pos);
    return live.selectsMatch ? cursor : searchBack(this, cursor, pos, () => getSearchCursor.call(this, pattern, new Pos(0, 0)));
  };

  patchKeys();
  patchPrompts();
  patchLineCommands();
  V.defineEx('wq', 'wq', (cm: any) => hooks.get(viewOf(cm))?.wq());
}

/** Clear Vim's global state (registers, last f/t search...) so levels never leak into each other. */
export function resetVimGlobals(clipboard = ''): void {
  V.resetVimGlobalState_();
  // The + register is the game's own clipboard. codemirror-vim would write to the real one.
  const registers = V.getRegisterController();
  const pushText = registers.pushText;
  registers.pushText = function (name: string, operator: string, text: string, linewise: boolean, blockwise: boolean) {
    if (name !== '+') return pushText.call(this, name, operator, text, linewise, blockwise);
    const lines = linewise && !text.endsWith('\n') ? text + '\n' : text;
    for (const register of [this.getRegister('+'), this.unnamedRegister]) register.setText(lines, linewise, blockwise);
  };
  registers.getRegister('+').setText(clipboard, clipboard.endsWith('\n'));
  // codemirror-vim tells its jump list about every search; the other jumps report themselves.
  Object.assign(V.getVimGlobalState_().jumpList, { add: (cm: any, from: { line: number; ch: number }) => leaveMark(cm, from), find: () => undefined });
}

/** Run something that resets Vim's global state, such as a hidden editor, and give the open editor its state back. */
export function keepingVimGlobals<T>(run: () => T): T {
  const kept = { ...V.getVimGlobalState_() };
  try {
    return run();
  } finally {
    const now = V.getVimGlobalState_();
    for (const name of Object.keys(now)) if (!(name in kept)) delete now[name];
    Object.assign(now, kept);
  }
}

export const clipboardText = (): string => V.getRegisterController().getRegister('+').toString();
