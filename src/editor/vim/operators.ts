import { SHIFT_WIDTH, straighten } from '../../core/indent';
import { Pos, V, live, viewOf } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** y, d, >, <, = and the case operators. */
export function patchOperators(): void {
  // The cursor goes to the start of what was yanked (yiw, yb, ya(, yip). codemirror-vim left it where it was,
  // so P after it pasted into the middle of the word.
  V.defineOperator('yank', (cm: any, args: any, ranges: any[], oldAnchor: any, newHead: any) => {
    const vim = cm.state.vim;
    V.getRegisterController().pushText(args.registerName, 'yank', cm.getSelection(), args.linewise, vim.visualBlock);
    const before = (a: any, b: any) => a.line < b.line || (a.line === b.line && a.ch < b.ch);
    const start = before(ranges[0].head, ranges[0].anchor) ? ranges[0].head : ranges[0].anchor;
    if (vim.visualMode) return [vim.sel.anchor, vim.sel.head].reduce((a, b) => (before(b, a) ? b : a), start);
    if (!args.linewise) return start;
    // Whole lines: yk and ygg land where the motion does, yj and yG stay, yip starts at its first letter.
    if (live.textObject || !newHead) return new Pos(start.line, 0);
    return before(newHead, oldAnchor) ? newHead : oldAnchor;
  });

  V.defineOperator('delete', (cm: any, args: any, ranges: any[]) => {
    const vim = cm.state.vim;
    let text: string;
    let finalHead: { line: number; ch: number };
    if (!vim.visualBlock) {
      let { anchor, head } = ranges[0];
      const last = cm.lastLine();
      const wholeLines = () => {
        args = { ...args, linewise: true };
        anchor = new Pos(anchor.line, 0);
        // From here on `head` is the start of the line after the last one.
        head = new Pos(head.line + 1, 0);
      };
      if (vim.visualMode && !args.linewise) {
        // A selection that goes past the last letter (v$, or v on an empty line) takes the line break too.
        const { anchor: a, head: h } = vim.sel;
        const end = a.line > h.line || (a.line === h.line && a.ch > h.ch) ? a : h;
        if (end.line < last && end.ch >= cm.getLine(end.line).length) head = new Pos(end.line + 1, 0);
      } else if (!args.linewise && head.line > anchor.line) {
        const indent = !cm.getLine(anchor.line).slice(0, anchor.ch).trim();
        if (head.ch === 0 && !live.textObject) {
          // An exclusive motion that ends in column 0 stops at the end of the line before, so db there keeps the
          // line break. From the start of a line it takes whole lines (`:help exclusive`).
          head = new Pos(head.line - 1, cm.getLine(head.line - 1).length);
          if (indent) wholeLines();
        }
        // What would leave nothing but a blank line takes whole lines too (dat, d}, d% on a block; `:help d-special`).
        if (!args.linewise && head.line > anchor.line && indent && !cm.getLine(head.line).slice(head.ch).trim()) wholeLines();
      }
      // Column 0 of an empty last line is the end of the line before it.
      const reachesEnd = head.line > last || (head.line === last && head.ch > 0 && head.ch >= cm.getLine(last).length);
      let tookNewline = false;
      if (args.linewise && reachesEnd && anchor.ch === 0 && anchor.line > cm.firstLine()) {
        // Take the newline before the first deleted line, so no empty line is left behind.
        anchor = new Pos(anchor.line - 1, cm.getLine(anchor.line - 1).length);
        tookNewline = true;
      }
      text = cm.getRange(anchor, head);
      cm.replaceRange('', anchor, head);
      // The register holds the lines themselves, as if the newline came after them.
      if (tookNewline) text = text.slice(1) + '\n';
      finalHead = anchor;
      if (args.linewise) {
        const line: string = cm.getLine(anchor.line);
        const first = line.search(/\S/);
        finalHead = new Pos(anchor.line, first === -1 ? line.length : first);
      }
    } else {
      text = cm.getSelection();
      cm.replaceSelections(ranges.map(() => ''));
      const a = ranges[0].anchor;
      const h = ranges[0].head;
      finalHead = a.line < h.line || (a.line === h.line && a.ch < h.ch) ? a : h;
    }
    // A motion that took nothing (d`a on the mark itself) leaves the register alone.
    if (text || args.linewise) V.getRegisterController().pushText(args.registerName, 'delete', text, args.linewise, vim.visualBlock);
    const line = Math.min(Math.max(finalHead.line, cm.firstLine()), cm.lastLine());
    const len: number = cm.getLine(line).length;
    return new Pos(line, Math.max(0, Math.min(finalHead.ch, len - 1)));
  });

  // > and < leave empty lines alone, and on a Visual block they shift by one step at its left edge.
  V.defineOperator('indent', (cm: any, args: any, ranges: any[]) => {
    const vim = cm.state.vim;
    const step = ' '.repeat((vim.visualMode ? args.repeat || 1 : 1) * SHIFT_WIDTH);
    const block: boolean = vim.visualBlock;
    const first: number = Math.min(ranges[0].anchor.line, ranges[0].head.line);
    const to = ranges.at(-1);
    const last = Math.max(to.anchor.line, to.head.line) - (args.linewise && !block ? 1 : 0);
    const column = block ? Math.min(ranges[0].anchor.ch, ranges[0].head.ch, vim.sel.anchor.ch, vim.sel.head.ch) : 0;
    for (let i = first; i <= last; i++) {
      const line: string = cm.getLine(i);
      if (line.length <= column) continue;
      if (args.indentRight) cm.replaceRange(step, new Pos(i, column));
      else {
        const spaces = Math.min(step.length, /^ */.exec(line.slice(column))![0].length);
        if (spaces > 0) cm.replaceRange('', new Pos(i, column), new Pos(i, column + spaces));
      }
    }
    return new Pos(first, block ? column : Math.max(0, (cm.getLine(first) as string).search(/\S/)));
  });

  // = gives each line the indent its braces ask for (codemirror-vim needs a language package for that).
  V.defineOperator('indentAuto', (cm: any, args: any, ranges: any[]) => {
    const ends = [ranges[0].anchor, ranges.at(-1).head].map((p: any) => p.line).sort((a, b) => a - b);
    const first: number = ends[0]!;
    const last: number = Math.max(first, ends[1]! - (args.linewise ? 1 : 0));
    const lines: string[] = viewOf(cm).state.doc.toJSON();
    straighten(lines, first, last).forEach((text, i) => {
      const old = lines[first + i]!;
      if (text !== old) cm.replaceRange(/^ */.exec(text)![0], new Pos(first + i, 0), new Pos(first + i, old.search(/\S|$/)));
    });
    return new Pos(first, Math.max(0, (cm.getLine(first) as string).search(/\S/)));
  });

  // gU, gu and g~ end at the start of what they changed. For whole lines that is the higher of the two ends of the
  // motion, and gUU goes back to the first letter but never forward to it. codemirror-vim stayed put for gUgg.
  V.defineOperator('changeCase', (cm: any, args: any, ranges: any[], oldAnchor: any, newHead: any) => {
    const swap = (c: string) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());
    const change = (text: string) => (args.toLower === true ? text.toLowerCase() : args.toLower === false ? text.toUpperCase() : [...text].map(swap).join(''));
    cm.replaceSelections(cm.getSelections().map(change));
    if (args.shouldMoveCursor) return newHead;
    const { anchor, head } = ranges[0];
    const start = head.line < anchor.line || (head.line === anchor.line && head.ch < anchor.ch) ? head : anchor;
    if (cm.state.vim.visualMode) return args.linewise ? oldAnchor : start;
    if (!args.linewise) return start;
    if (live.textObject) return new Pos(start.line, 0);
    if (newHead.line !== oldAnchor.line) return newHead.line < oldAnchor.line ? newHead : oldAnchor;
    return new Pos(oldAnchor.line, Math.min(oldAnchor.ch, (cm.getLine(oldAnchor.line) as string).search(/\S|$/)));
  });
  // codemirror-vim did not count g~ as a change, so . repeated the one before it.
  V.mapCommand('g~', 'operator', 'changeCase', {}, { isEdit: true });
}
