import { CodeMirror, Vim } from '@replit/codemirror-vim';
import type { EditorView } from '@codemirror/view';

/* eslint-disable @typescript-eslint/no-explicit-any */

let patched = false;

/** Per-editor hooks that the global Vim patches call back into. */
export interface EditorHooks {
  undo: () => void;
  wq: () => void;
}
const hooks = new WeakMap<EditorView, EditorHooks>();

export function registerHooks(view: EditorView, h: EditorHooks): void {
  hooks.set(view, h);
}

const viewOf = (cm: any): EditorView => cm.cm6 as EditorView;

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
 * - `:wq` exists and tells the level it ran.
 *
 * src/core/motions.ts models the same motions for the solver.
 */
export function patchVim(): void {
  if (patched) return;
  patched = true;
  const V = Vim as any;
  const Pos = (CodeMirror as any).Pos as new (line: number, ch: number) => { line: number; ch: number };

  V.defineMotion('moveByLines', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    let endCh = head.ch;
    switch (vim.lastMotion) {
      case this.moveByLines:
      case this.moveByDisplayLines:
      case this.moveByScroll:
      case this.moveToColumn:
      case this.moveToEol:
        endCh = vim.lastHPos;
        break;
      default:
        vim.lastHPos = endCh;
    }
    const repeat = motionArgs.repeat + (motionArgs.repeatOffset || 0);
    let line = motionArgs.forward ? head.line + repeat : head.line - repeat;
    line = Math.min(Math.max(line, cm.firstLine()), cm.lastLine());
    if (line === head.line && repeat !== 0) return new Pos(head.line, head.ch);
    if (motionArgs.toFirstChar) {
      const text: string = cm.getLine(line);
      const first = text.search(/\S/);
      endCh = first === -1 ? text.length : first;
      vim.lastHPos = endCh;
    }
    return new Pos(line, endCh);
  });

  V.defineMotion('moveByParagraph', function (cm: any, head: any, motionArgs: any) {
    return paragraphMotion(cm, head, motionArgs, Pos);
  });

  const commands = (CodeMirror as any).commands;
  commands.undo = (cm: any) => hooks.get(viewOf(cm))?.undo();
  commands.redo = () => {};

  V.defineEx('wq', 'wq', (cm: any) => hooks.get(viewOf(cm))?.wq());
}

function paragraphMotion(cm: any, head: any, motionArgs: any, Pos: new (l: number, c: number) => unknown) {
  const dir = motionArgs.forward ? 1 : -1;
  let repeat = motionArgs.repeat;
  const max = cm.lastLine();
  const isEmpty = (i: number) => !cm.getLine(i);
  const isBoundary = (i: number) => !isEmpty(i) && isEmpty(i + dir);
  let i = head.line;
  while (i >= cm.firstLine() && i <= max && repeat > 0) {
    if (isBoundary(i)) repeat--;
    i += dir;
  }
  if (dir > 0 && i > max) return new Pos(max, cm.getLine(max).length);
  return new Pos(i, 0);
}

/** Clear Vim's global state (registers, last f/t search...) so levels never leak into each other. */
export function resetVimGlobals(): void {
  (Vim as any).resetVimGlobalState_();
}
