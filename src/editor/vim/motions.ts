import { HALF_SCREEN, findCharacter } from '../../core/motions';
import { leaveMark } from './jumpList';
import { Pos, V, live, takeLines, type At } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Motions that codemirror-vim does otherwise than Vim. src/core/motions.ts models the same ones for the solver. */
export function patchMotions(): void {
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
    // No move at the first or last line; null also stops an operator (dj there does nothing).
    if (line === head.line && repeat !== 0) return null;
    if (motionArgs.toFirstChar) {
      const text: string = cm.getLine(line);
      const first = text.search(/\S/);
      endCh = first === -1 ? text.length : first;
      vim.lastHPos = endCh;
    }
    return new Pos(line, endCh);
  });

  V.defineMotion('moveByScroll', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    const line = Math.min(Math.max(head.line + (motionArgs.forward ? HALF_SCREEN : -HALF_SCREEN), cm.firstLine()), cm.lastLine());
    if (line === head.line) {
      const sticky = [this.moveByLines, this.moveByDisplayLines, this.moveByScroll, this.moveToColumn, this.moveToEol];
      if (!sticky.includes(vim.lastMotion)) vim.lastHPos = head.ch;
      return new Pos(head.line, head.ch);
    }
    // The window moves with the cursor, so it keeps its place on the screen.
    cm.scrollTo(null, cm.getScrollInfo().top + (line - head.line) * cm.defaultTextHeight());
    const text: string = cm.getLine(line);
    const first = text.search(/\S/);
    vim.lastHPos = first === -1 ? text.length : first;
    return new Pos(line, vim.lastHPos);
  });

  V.defineMotion('moveByParagraph', function (cm: any, head: any, motionArgs: any, vim: any, input: any) {
    const to: any = paragraphMotion(cm, head, motionArgs);
    if (!to) return null;
    leaveMark(cm, head);
    motionArgs.toJumplist = true;
    if (vim.visualMode || !input?.operator) return to;
    // Between two starts of lines { and } take the lines, without the last one (`:help exclusive-linewise`).
    const [start, end] = to.line < head.line ? [to, head] : [head, to];
    const lines = end.line > start.line && end.ch === 0 && (cm.getLine(start.line) as string).slice(0, start.ch).trim() === '';
    const toEnd = to.line === cm.lastLine() && to.ch > 0;
    takeLines(lines && !toEnd, motionArgs, input);
    if (!lines || toEnd) return to;
    const last = new Pos(end.line - 1, 0);
    if (to.line > head.line) return last;
    motionArgs.toJumplist = false; // The jump list cannot take a range.
    return [last, to];
  });

  // gg and G. With a count past the end (99G) codemirror-vim lands in column 0 of the last line;
  // Vim goes to its first letter, as G does.
  V.defineMotion('moveToLineOrEdgeOfDocument', (cm: any, head: any, motionArgs: any) => {
    leaveMark(cm, head);
    const n = motionArgs.repeatIsExplicit ? motionArgs.repeat - 1 : motionArgs.forward ? cm.lastLine() : cm.firstLine();
    const line = Math.min(Math.max(n, cm.firstLine()), cm.lastLine());
    const text: string = cm.getLine(line);
    const first = text.search(/\S/);
    return new Pos(line, first === -1 ? text.length : first);
  });

  // On the last line a count that asks for more lines fails (2dd, 3>>, 2D, 2$). Higher up it takes what is there.
  const tooFar = (cm: any, head: any, motionArgs: any) => motionArgs.repeat > 1 && head.line === cm.lastLine();
  V.defineMotion('expandToLine', (cm: any, head: any, motionArgs: any) =>
    tooFar(cm, head, motionArgs) ? null : new Pos(head.line + motionArgs.repeat - 1, Infinity));
  V.defineMotion('moveToEol', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    if (tooFar(cm, head, motionArgs)) {
      const sticky = [this.moveByLines, this.moveByDisplayLines, this.moveByScroll, this.moveToColumn, this.moveToEol];
      if (!sticky.includes(vim.lastMotion)) vim.lastHPos = head.ch;
      return null;
    }
    vim.lastHPos = Infinity;
    const to = cm.clipPos(new Pos(head.line + motionArgs.repeat - 1, Infinity));
    to.ch--;
    vim.lastHSPos = cm.charCoords(to, 'div').left;
    // A Visual block takes the line as it is, so 3$ on the last lines must stop at the last one.
    return new Pos(Math.min(head.line + motionArgs.repeat - 1, cm.lastLine()), Infinity);
  });

  // f F t T ; and %. A letter that is not there cancels the operator too: codemirror-vim deleted the
  // letter under the cursor for a df that found nothing.
  const charMotion = (increment: number) => (cm: any, head: any, args: any) => {
    Object.assign(V.getVimGlobalState_().lastCharacterSearch, { increment, forward: args.forward, selectedCharacter: args.selectedCharacter });
    const ch = findCharacter(cm.getLine(head.line), head.ch, args.repeat, args.forward, args.selectedCharacter);
    return ch === -1 ? null : new Pos(head.line, ch + increment);
  };
  V.defineMotion('moveToCharacter', charMotion(0));
  V.defineMotion('moveTillCharacter', (cm: any, head: any, args: any) => charMotion(args.forward ? -1 : 1)(cm, head, args));
  V.defineMotion('repeatLastCharacterSearch', (cm: any, head: any, args: any) => {
    const last = V.getVimGlobalState_().lastCharacterSearch;
    const forward = args.forward === last.forward;
    const increment = last.increment ? (forward ? -1 : 1) : 0;
    args.inclusive = forward;
    const ch = findCharacter(cm.getLine(head.line), head.ch - increment, args.repeat, forward, last.selectedCharacter);
    return ch === -1 ? null : new Pos(head.line, ch + increment);
  });
  // gn looks forward also after ? and #, and takes no count: 3. after cgn changes one match.
  V.defineMotion('selectMatch', function (this: any, cm: any, head: any, args: any, vim: any, input: any) {
    const search = V.getVimGlobalState_();
    const { isReversed } = search;
    search.isReversed = false;
    live.selectsMatch = true;
    try {
      return this.findAndSelectNextInclusive(cm, head, { ...args, repeat: 1 }, vim, input);
    } finally {
      search.isReversed = isReversed;
      live.selectsMatch = false;
    }
  });
  V.mapCommand('gn', 'motion', 'selectMatch', { forward: true });
  V.defineMotion('moveToMatchedSymbol', (cm: any, head: any) => {
    const ahead = (cm.getLine(head.line) as string).slice(head.ch).search(/[()[\]{}]/);
    const to = ahead === -1 ? null : cm.findMatchingBracket(new Pos(head.line, head.ch + ahead)).to;
    if (to) leaveMark(cm, head);
    return to;
  });
}

/**
 * Run an operator that goes to a match. codemirror-vim drops a line break and the indent after it from the end of
 * every forward motion, but only w does that in Vim: d/word on the first word of a line takes the indent too.
 */
export function upToMatch<T>(cm: any, operator: string, run: () => T): T {
  cm.getRange = (from: At, to: At) => {
    delete cm.getRange;
    return to.ch > 0 || operator === 'delete' ? '' : cm.getRange(from, to);
  };
  try {
    return run();
  } finally {
    delete cm.getRange;
  }
}

/** Maps that belong to them. */
export function mapMotions(): void {
  // + - and _ take whole lines after an operator, like j and k.
  V.mapCommand('+', 'motion', 'moveByLines', { forward: true, toFirstChar: true, linewise: true });
  V.mapCommand('-', 'motion', 'moveByLines', { forward: false, toFirstChar: true, linewise: true });
  V.mapCommand('_', 'motion', 'moveByLines', { forward: true, toFirstChar: true, repeatOffset: -1, linewise: true });

  // e does not say that it goes forward, or an operator would treat it like w: d2e that ended on the first
  // letter of a line (the word "a") stopped at the line before.
  V.defineMotion('moveToWordEnd', function (this: any, cm: any, head: any, motionArgs: any, vim: any) {
    return this.moveByWords(cm, head, { ...motionArgs, forward: true, wordEnd: true }, vim);
  });
  V.mapCommand('e', 'motion', 'moveToWordEnd', { inclusive: true });
  V.mapCommand('E', 'motion', 'moveToWordEnd', { inclusive: true, bigWord: true });

  // b and ge at the start of the text fail, so cb does not start typing there. cb at the start of a line stops at the
  // end of the line before (`:help exclusive`); codemirror-vim glued the two lines together.
  V.defineMotion('moveWordBack', function (this: any, cm: any, head: any, motionArgs: any, vim: any, input: any) {
    const to = this.moveByWords(cm, head, motionArgs, vim);
    if (!to || (to.line === head.line && to.ch === head.ch)) return null;
    const joins = input?.operator === 'change' && !motionArgs.wordEnd && head.ch === 0 && to.line < head.line;
    return joins ? [new Pos(head.line - 1, cm.getLine(head.line - 1).length), to] : to;
  });
  V.mapCommand('b', 'motion', 'moveWordBack', { forward: false, wordEnd: false });
  V.mapCommand('B', 'motion', 'moveWordBack', { forward: false, wordEnd: false, bigWord: true });
  V.mapCommand('ge', 'motion', 'moveWordBack', { forward: false, wordEnd: true, inclusive: true });
  V.mapCommand('gE', 'motion', 'moveWordBack', { forward: false, wordEnd: true, bigWord: true, inclusive: true });
}

function paragraphMotion(cm: any, head: any, motionArgs: any) {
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
  // The last step may end at the edge of the text. With more steps left Vim does not move at all.
  if (repeat > 1 || (repeat === 1 && !isEmpty(dir > 0 ? max : 0))) return null;
  if (dir > 0 && i > max) return new Pos(max, cm.getLine(max).length);
  return new Pos(Math.max(i, cm.firstLine()), 0);
}
