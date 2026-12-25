import { CodeMirror } from '@replit/codemirror-vim';
import { quoteObject } from '../../core/quotes';
import { tagAround, tagOffset, type TagPair } from '../../core/tags';
import { Pos, V, takeLines, type At } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** The tag a key works on, once it is known. */
let tagInUse: TagPair | null = null;

export const tagAt = (cm: any, head: At) =>
    tagAround(cm.getValue(), cm.indexFromPos(new Pos(head.line, tagOffset(cm.getLine(head.line), head.ch))));

/** Run `key` with this tag as the one that it and at take. */
export function withTag<T>(tag: TagPair, key: () => T): T {
  tagInUse = tag;
  try {
    return key();
  } finally {
    tagInUse = null;
  }
}

/** iw, i( and i" turn V into v, as in Vim. */
function leaveLines(cm: any): void {
  const { vim } = cm.state;
  if (!vim.visualMode || !vim.visualLine) return;
  vim.visualLine = false;
  (CodeMirror as any).signal(cm, 'vim-mode-change', { mode: 'visual', subMode: '' });
}

/** ip, i( and the other brackets, quotes, and HTML tags. */
export function patchTextObjects(): void {
  // di{ on a block of lines takes the lines between the brackets and leaves the closing one where it is.
  // codemirror-vim pulled an indented } up behind the {.
  V.defineMotion('textObject', function (this: any, cm: any, head: any, motionArgs: any, vim: any, input: any) {
    if (motionArgs.selectedCharacter === 'p' && !vim.visualMode) {
      const lines = paragraphLines((cm.getValue() as string).split('\n'), head.line, motionArgs.repeat || 1, !motionArgs.textObjectInner);
      if (!lines) return null;
      takeLines(true, motionArgs, input);
      return [new Pos(lines[0], 0), new Pos(lines[1], 0)];
    }
    const { anchor } = vim.sel;
    const inLinesMode = vim.visualMode && vim.visualLine && motionArgs.selectedCharacter !== 'p';
    const [selected] = inLinesMode ? cm.listSelections() : [];
    // codemirror-vim looks for the word at the end of what is drawn as selected, which for V is another place.
    if (inLinesMode) cm.setSelection(head, head);
    const found = counted(cm, head, motionArgs, (at) => this.textObjectManipulation(cm, at, motionArgs, vim));
    if (inLinesMode && !found) cm.setSelection(selected.anchor, selected.head);
    if (inLinesMode && found) leaveLines(cm);
    // A selection that has grown already keeps its start.
    const grown = anchor.line < head.line || (anchor.line === head.line && anchor.ch < head.ch);
    const range = inLinesMode && grown && /[wW]/.test(motionArgs.selectedCharacter) && Array.isArray(found) ? [anchor, found[1]] : found;
    if (!Array.isArray(range) || !/^[(){}[\]<>bB]$/.test(motionArgs.selectedCharacter)) return range;
    if (vim.visualMode) {
      // vi{ selects those lines up to their line break. The } is one after the end of the selection.
      const [from, to] = range;
      const close = to.ch >= cm.getLine(to.line).length ? new Pos(to.line + 1, 0) : new Pos(to.line, to.ch + 1);
      const inLines = !!motionArgs.textObjectInner && close.line > from.line + 1 && close.line <= cm.lastLine()
        && from.ch >= cm.getLine(from.line).length && (cm.getLine(close.line) as string).slice(0, close.ch).trim() === '';
      return inLines ? [new Pos(from.line + 1, 0), new Pos(close.line - 1, cm.getLine(close.line - 1).length)] : range;
    }
    const [start, end] = range;
    const lines = !!motionArgs.textObjectInner && end.line > start.line + 1
      && start.ch >= cm.getLine(start.line).length && (cm.getLine(end.line) as string).slice(0, end.ch).trim() === '';
    takeLines(lines, motionArgs, input);
    if (lines) return [new Pos(start.line + 1, 0), new Pos(end.line - 1, 0)];
    if (!motionArgs.textObjectInner || end.line === start.line || start.ch < cm.getLine(start.line).length) return range;
    // The line break after the { stays also when the } has text before it, or nothing at all.
    const next = new Pos(start.line + 1, 0);
    return [next, end.line === next.line && (cm.getLine(end.line) as string).slice(0, end.ch).trim() === '' ? next : end];
  });
  V.mapCommand('a<character>', 'motion', 'textObject', {});
  V.mapCommand('i<character>', 'motion', 'textObject', { textObjectInner: true });

  for (const quote of ['"', "'", '`']) {
    for (const kind of ['i', 'a']) {
      const name = `quote ${kind}${quote}`;
      V.defineMotion(name, (cm: any, head: any) => {
        const span = quoteObject(cm.getLine(head.line), head.ch, quote, kind === 'a');
        if (!span) return null;
        const { vim } = cm.state;
        if (!vim.visualMode) return [new Pos(head.line, span[0]), new Pos(head.line, span[1])];
        leaveLines(cm);
        // A selection includes its last letter. One that was only just started begins with the string.
        const { anchor } = vim.sel;
        const fresh = anchor.line === head.line && anchor.ch === head.ch;
        const start = fresh || anchor.line > head.line ? span[0] : Math.min(anchor.ch, span[0]);
        return [new Pos(fresh ? head.line : Math.min(anchor.line, head.line), start), new Pos(head.line, Math.max(span[0], span[1] - 1))];
      });
      V.mapCommand(kind + quote, 'motion', name, {});
    }
  }

  (CodeMirror as any).findMatchingTag = (cm: any, head: { line: number; ch: number }) => {
    const tag = tagInUse ?? tagAt(cm, head);
    const span = ([from, to]: [number, number]) => ({ from: cm.posFromIndex(from), to: cm.posFromIndex(to) });
    return tag && { open: span(tag.open), close: span(tag.close) };
  };
  (CodeMirror as any).findEnclosingTag = () => null;
}

const BRACKETS: Record<string, string> = { '(': '()', ')': '()', b: '()', '{': '{}', '}': '{}', B: '{}', '[': '[]', ']': '[]', '<': '<>', '>': '<>' };

/**
 * A text object with a count. 2i( is the pair around the pair around the cursor, which codemirror-vim did not know.
 * When there are not enough pairs, or not enough words left in the text for 3aw, nothing happens.
 */
function counted(cm: any, head: At, args: any, find: (at: At) => any): any {
  const repeat: number = args.repeat || 1;
  const kind: string = args.selectedCharacter;
  if (repeat === 1) return find(head);
  const pair = BRACKETS[kind];
  if (pair) {
    const text: string = cm.getValue();
    let at = cm.indexFromPos(head);
    if (text[at] !== pair[0]) at = opening(text, at, pair);
    for (let left = repeat - 1; left > 0 && at >= 0; left--) at = opening(text, at, pair);
    return at < 0 ? null : find(cm.posFromIndex(at));
  }
  if (!/[wW]/.test(kind) || cm.state.vim.visualMode) return find(head);
  const all = find(head);
  args.repeat = repeat - 1;
  const fewer = find(head);
  args.repeat = repeat;
  const same = Array.isArray(all) && Array.isArray(fewer) && all[1].line === fewer[1].line && all[1].ch === fewer[1].ch;
  return same ? null : all;
}

/** Where the pair begins that has `at` inside it, or -1. */
function opening(text: string, at: number, pair: string): number {
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (text[i] === pair[1]) depth++;
    else if (text[i] === pair[0] && depth-- === 0) return i;
  }
  return -1;
}

/**
 * The first and last line of ip or ap, the way Vim finds them (current_par in textobject.c), or null when there are
 * not enough paragraphs. ap on the last one takes the empty lines before it: there are none after it.
 */
function paragraphLines(text: readonly string[], at: number, count: number, around: boolean): [number, number] | null {
  const blank = (i: number) => text[i]!.trim() === '';
  const onBlank = blank(at);
  let start = at;
  while (start > 0 && blank(start - 1) === onBlank) start--;
  let end = start;
  while (end < text.length && blank(end)) end++;
  end--;
  const skip = (white: boolean) => {
    while (end + 1 < text.length && blank(end + 1) === white) end++;
  };
  for (let left = !around && onBlank ? count - 1 : count; left > 0; left--) {
    if (end >= text.length - 1) return null;
    const white = blank(end + 1);
    if (around || !white) skip(false);
    if (around && onBlank && left === 1) break;
    if (around || white) skip(true);
  }
  if (around && !onBlank && !blank(end)) while (start > 0 && blank(start - 1)) start--;
  return [start, end];
}
