import { addToNumber } from '../../core/numbers';
import { Pos, V, viewOf } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** gv, p, Ctrl-a, Ctrl-x, J, o and O. */
export function patchActions(): void {
  // gv keeps the columns and follows the lines, as Vim's '< and '> marks do. codemirror-vim lost the selection
  // once its text was replaced (:sort), and moved it with changes inside a line.
  V.defineAction('selectAgain', function (this: any, cm: any, args: any, vim: any) {
    const old = vim.lastSelection;
    if (!old) return;
    const place = (mark: any, was: { line: number; ch: number }) => {
      const line = Math.min(mark.find()?.line ?? was.line, cm.lastLine());
      const length = cm.getLine(line).length;
      const at = new Pos(line, Math.min(was.ch, old.visualLine ? length : Math.max(0, length - 1)));
      return { find: () => at };
    };
    vim.lastSelection = { ...old, anchorMark: place(old.anchorMark, old.anchor), headMark: place(old.headMark, old.head) };
    this.reselectLastSelection(cm, args, vim);
  });
  V.mapCommand('gv', 'action', 'selectAgain', {});

  // P leaves the cursor on the last pasted letter; codemirror-vim put it one further.
  V.defineAction('paste', function (this: any, cm: any, args: any, vim: any) {
    const register = V.getRegisterController().getRegister(args.registerName);
    const text: string = register.toString();
    const visual: boolean = vim.visualMode;
    const { linewise, blockwise } = register;
    // Over whole lines, or with whole lines, the cursor goes to the first pasted line. codemirror-vim left it at the end.
    const top: number = visual ? Math.min(vim.sel.anchor.line, vim.sel.head.line) : 0;
    const landing = visual && !vim.visualBlock && (vim.visualLine || linewise) ? top + (vim.visualLine ? 0 : 1) : null;
    this.continuePaste(cm, args, vim, text, register);
    if (landing !== null && text) cm.setCursor(new Pos(landing, Math.max(0, (cm.getLine(landing) as string).search(/\S/))));
    // P over a selection keeps what was yanked, so it can be pasted again; p swaps the two.
    if (visual && !args.after && !args.registerName && text) register.setText(text, linewise, blockwise);
    if (visual || args.after || !text || register.linewise || register.blockwise || text.includes('\n')) return;
    const at = cm.getCursor();
    cm.setCursor(new Pos(at.line, at.ch - 1));
  });

  // Ctrl-a and Ctrl-x. codemirror-vim read 09 as octal: an error, or NaN in the text.
  V.defineAction('incrementNumberToken', (cm: any, args: any) => {
    const { line, ch } = cm.getCursor();
    const r = addToNumber(cm.getLine(line), ch, (args.increase ? 1 : -1) * args.repeat);
    if (!r) return;
    cm.replaceRange(r.text, new Pos(line, r.from), new Pos(line, r.to));
    cm.setCursor(new Pos(line, r.from + r.text.length - 1));
  });

  // Joining: no space next to an empty line or before a ), nothing on the last line, and one selected line
  // joins the next (do_join in Vim's ops.c). gJ keeps the spaces.
  V.defineAction('joinLines', (cm: any, args: any, vim: any) => {
    const visual: boolean = vim.visualMode;
    const lines = visual ? [vim.sel.anchor.line, vim.sel.head.line].sort((a, b) => a - b) : [cm.getCursor().line];
    const first: number = lines[0]!;
    const wanted = visual ? Math.max(1, lines[1]! - first) : Math.max(1, args.repeat - 1);
    const count = Math.min(wanted, cm.lastLine() - first);
    if (visual) V.exitVisualMode(cm, false);
    if (count < 1) {
      if (visual) cm.setCursor(vim.sel.head);
      return;
    }
    let text: string = cm.getLine(first);
    let at = text.length;
    for (let i = first + 1; i <= first + count; i++) {
      const next: string = args.keepSpaces ? cm.getLine(i) : cm.getLine(i).trimStart();
      at = text.length;
      text += (!args.keepSpaces && text !== '' && next !== '' && !/^\)/.test(next) && !/\s$/.test(text) ? ' ' : '') + next;
    }
    const start = cm.getLine(first).length;
    cm.replaceRange(text.slice(start), new Pos(first, start), new Pos(first + count, cm.getLine(first + count).length));
    cm.setCursor(new Pos(first, Math.max(0, Math.min(at, text.length - 1))));
  });

  // o and O take the indent of the line the cursor is on (Vim's 'autoindent'). codemirror-vim gave O the indent
  // of the line above.
  V.defineAction('newLineAndEnterInsertMode', function (this: any, cm: any, args: any, vim: any) {
    vim.insertMode = true;
    const { line } = cm.getCursor();
    const text: string = cm.getLine(line);
    const indent = /^\s*/.exec(text)![0];
    if (args.after) cm.replaceRange('\n' + indent, new Pos(line, text.length));
    else cm.replaceRange(indent + '\n', new Pos(line, 0));
    const opened = args.after ? line + 1 : line;
    cm.setCursor(new Pos(opened, indent.length));
    this.enterInsertMode(cm, { repeat: args.repeat }, vim);
    const more = args.after ? 0 : (args.repeat || 1) - 1;
    if (!indent && !more) return;
    // With nothing typed, Esc takes the indent away again.
    const { doc } = viewOf(cm).state;
    const onMode = (e: { mode: string }) => {
      if (e.mode !== 'normal') return;
      cm.off('vim-mode-change', onMode);
      // 3O opens its lines one below the other, and ends on the last one.
      const { line: at, ch } = cm.getCursor();
      if (more && at === opened) cm.setCursor(new Pos(Math.min(opened + more, cm.lastLine()), ch));
      if (viewOf(cm).state.doc.eq(doc)) cm.replaceRange('', new Pos(opened, 0), new Pos(opened, indent.length));
    };
    cm.on('vim-mode-change', onMode);
  });
}
