import { CodeMirror, Vim } from '@replit/codemirror-vim';

/* eslint-disable @typescript-eslint/no-explicit-any */

let patched = false;

/**
 * Game-wide tweaks to the codemirror-vim emulation, applied once.
 *
 * codemirror-vim moves to the start of the line when `k` is pressed on the
 * first line, and to the end of the line when `j` is pressed on the last line.
 * Real Vim does not move at all. We replace the `moveByLines` motion with a
 * port of the original that keeps real Vim's behavior, so players never learn
 * a trick that fails in real Vim. The motion keeps its name, so the
 * "remember the column" logic (which compares against `this.moveByLines`)
 * keeps working.
 *
 * src/core/motions.ts models the same behavior for the solver.
 */
export function patchVim(): void {
  if (patched) return;
  patched = true;
  const Pos = (CodeMirror as any).Pos as new (line: number, ch: number) => { line: number; ch: number };
  (Vim as any).defineMotion('moveByLines', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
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
}
