import { samePos } from './pos';
import type { Key, Pos } from './types';
import { NO_JUMPS, pushJump, walkJumps, type JumpList } from './jumps';
import { searchPattern } from './vimPattern';

/**
 * A pure model of the Normal-mode motions used by the game.
 *
 * It is a port of @replit/codemirror-vim-core (moveByCharacters, moveByLines,
 * moveToWord/findWord, moveToCharacter/repeatLastCharacterSearch,
 * moveToFirstNonWhiteSpaceCharacter, moveToLineOrEdgeOfDocument,
 * findParagraph, moveToMatchedSymbol, findNext, moveToEol and
 * clipCursorToContent), plus the game's patches that make `j`/`k` and `}`
 * behave like real Vim at the edges of the document (src/editor/vimSetup.ts).
 *
 * Playwright compares this model with the real editor (e2e/motions.spec.ts).
 */

export type LastMotion = 'none' | 'chars' | 'lines' | 'words' | 'startOfLine' | 'eol' | 'column' | 'other';

export interface CharSearch {
  forward: boolean;
  /** 0 for f/F, -1 for t, 1 for T (codemirror-vim's lastCharacterSearch.increment). */
  increment: number;
  char: string;
}

export interface CursorState {
  line: number;
  ch: number;
  /** vim.lastHPos: the remembered column for j/k. Infinity after `$`. */
  lastHPos: number;
  lastMotion: LastMotion;
  lastFind: CharSearch;
  /** Last search pattern (`/`, `*` or `#`), or null. */
  lastSearch: string | null;
  /** `#` searches backward, and `n` then keeps going backward. */
  searchBack: boolean;
  /** `*` and `#` ignore case; `/` uses smartcase. */
  searchIgnoreCase: boolean;
  /** Places Ctrl-o and Ctrl-i go to. */
  jumps: JumpList;
}

export type MotionName =
  | 'h' | 'j' | 'k' | 'l' | 'w' | 'b' | 'e' | 'W' | 'B' | 'E' | '0' | '^' | '$'
  | 'gg' | 'G' | '{' | '}' | '%' | 'f' | 'F' | 't' | 'T' | ';' | ',' | '/' | 'n' | '*' | '#'
  | 'ge' | 'gE' | '_' | '+' | '-' | '|' | '<C-d>' | '<C-u>' | '<C-o>' | '<C-i>' | 'gd';

/** Motions that Vim remembers in the jump list. */
const JUMPS: ReadonlySet<MotionName> = new Set(['gg', 'G', '{', '}', '%', '/', 'n', '*', '#']);

/** Long files (level.scroll) are shown in a window this many lines high. */
export const SCREEN_ROWS = 12;
/** Lines Ctrl-d and Ctrl-u move: half a window, the same everywhere so paths can be compared. */
export const HALF_SCREEN = SCREEN_ROWS / 2;

export interface MotionCommand {
  motion: MotionName;
  /** Explicit count, if one was typed. */
  count?: number;
  /** Character for f/F/t/T. */
  char?: string;
  /** Pattern for `/`. */
  pattern?: string;
}

export const NO_FIND: CharSearch = { forward: true, increment: 0, char: '' };

export function initialCursor(pos: Pos): CursorState {
  return { line: pos.line, ch: pos.ch, lastHPos: -1, lastMotion: 'none', lastFind: NO_FIND, lastSearch: null, searchBack: false, searchIgnoreCase: false, jumps: NO_JUMPS };
}

// Same definition codemirror-vim uses for CodeMirror.isWordChar.
const WORD_CHAR = /[\w\p{Alphabetic}\p{Number}_]/u;
// Character classes, cached per character: the solver asks millions of times.
const charClass = new Map<string, 0 | 1 | 2>();
/** 0 blank (or nothing), 1 word character, 2 punctuation. */
function classOf(c: string): 0 | 1 | 2 {
  let k = charClass.get(c);
  if (k === undefined) {
    k = c === '' || /\s/.test(c) ? 0 : WORD_CHAR.test(c) ? 1 : 2;
    charClass.set(c, k);
  }
  return k;
}
const isWordChar = (c: string) => classOf(c) === 1;
const isPunct = (c: string) => classOf(c) === 2;
const WORD_TESTS = [isWordChar, isPunct];
// A WORD (W B E) is any run of non-blank characters, punctuation included.
const BIG_WORD_TESTS = [(c: string) => classOf(c) !== 0];

interface Word {
  from: number;
  to: number;
  line: number;
}

function findWord(lines: readonly string[], cur: Pos, forward: boolean, emptyLineIsWord: boolean, big = false): Word | null {
  const tests = big ? BIG_WORD_TESTS : WORD_TESTS;
  let lineNum = cur.line;
  let pos = cur.ch;
  let line = lines[lineNum] ?? '';
  const dir = forward ? 1 : -1;
  const isLine = (n: number) => n >= 0 && n < lines.length;

  if (emptyLineIsWord && line === '') {
    lineNum += dir;
    if (!isLine(lineNum)) return null;
    line = lines[lineNum]!;
    pos = forward ? 0 : line.length;
  }

  for (;;) {
    if (emptyLineIsWord && line === '') return { from: 0, to: 0, line: lineNum };
    const stop = dir > 0 ? line.length : -1;
    let wordStart = stop;
    let wordEnd = stop;
    while (pos !== stop) {
      let foundWord = false;
      for (let i = 0; i < tests.length && !foundWord; ++i) {
        const test = tests[i]!;
        if (test(line.charAt(pos))) {
          wordStart = pos;
          while (pos !== stop && test(line.charAt(pos))) pos += dir;
          wordEnd = pos;
          foundWord = wordStart !== wordEnd;
          if (wordStart === cur.ch && lineNum === cur.line && wordEnd === wordStart + dir) {
            continue; // Started at the end of a word. Find the next one.
          }
          return { from: Math.min(wordStart, wordEnd + 1), to: Math.max(wordStart, wordEnd), line: lineNum };
        }
      }
      if (!foundWord) pos += dir;
    }
    lineNum += dir;
    if (!isLine(lineNum)) return null;
    line = lines[lineNum]!;
    pos = dir > 0 ? 0 : line.length;
  }
}

// Word moves on a text the solver froze (stage 72): it asks the same ones from the same places many times.
// Only frozen texts, because a text that can change under the cache would give old answers.
const wordCache = new WeakMap<readonly string[], Map<number, Pos | null>>();

function moveToWord(lines: readonly string[], start: Pos, repeatIn: number, forward: boolean, wordEnd: boolean, big = false): Pos | null {
  if (!Object.isFrozen(lines) || repeatIn > 255 || start.ch >= 4096) return moveToWordNow(lines, start, repeatIn, forward, wordEnd, big);
  let cache = wordCache.get(lines);
  if (!cache) wordCache.set(lines, (cache = new Map()));
  const key = ((start.line * 4096 + start.ch) * 256 + repeatIn) * 8 + (forward ? 4 : 0) + (wordEnd ? 2 : 0) + (big ? 1 : 0);
  let r = cache.get(key);
  if (r === undefined) {
    r = moveToWordNow(lines, start, repeatIn, forward, wordEnd, big);
    cache.set(key, r);
  }
  return r && { line: r.line, ch: r.ch };
}

function moveToWordNow(lines: readonly string[], start: Pos, repeatIn: number, forward: boolean, wordEnd: boolean, big = false): Pos | null {
  let repeat = repeatIn;
  if ((forward && !wordEnd) || (!forward && wordEnd)) repeat++;
  const emptyLineIsWord = !(forward && wordEnd);
  const words: Word[] = [];
  let cur = start;
  for (let i = 0; i < repeat; i++) {
    const word = findWord(lines, cur, forward, emptyLineIsWord, big);
    if (!word) {
      const last = lines.length - 1;
      const eodCh = lines[last]!.length;
      words.push(forward ? { line: last, from: eodCh, to: eodCh } : { line: 0, from: 0, to: 0 });
      break;
    }
    words.push(word);
    cur = { line: word.line, ch: forward ? word.to - 1 : word.from };
  }
  const shortCircuit = words.length !== repeat;
  const firstWord = words[0]!;
  let lastWord = words.pop();
  if (forward && !wordEnd) {
    if (!shortCircuit && (firstWord.from !== start.ch || firstWord.line !== start.line)) lastWord = words.pop();
    return lastWord ? { line: lastWord.line, ch: lastWord.from } : null;
  }
  if (forward && wordEnd) return lastWord ? { line: lastWord.line, ch: lastWord.to - 1 } : null;
  if (!forward && wordEnd) {
    // ge, gE: like w, the extra word found first is dropped unless the cursor started on it.
    if (!shortCircuit && (firstWord.to !== start.ch || firstWord.line !== start.line)) lastWord = words.pop();
    return lastWord ? { line: lastWord.line, ch: lastWord.to } : null;
  }
  return lastWord ? { line: lastWord.line, ch: lastWord.from } : null;
}

function firstNonBlank(text: string): number {
  if (!text) return 0;
  const i = text.search(/\S/);
  return i === -1 ? text.length : i;
}

/**
 * The column of the count-th `char` to the right or left of a column, or -1.
 * The editor uses this too: codemirror-vim found a letter in column 0 from column 0 itself
 * (lastIndexOf takes -1 as 0), so `Tx` there went right.
 */
export function findCharacter(line: string, ch: number, repeat: number, forward: boolean, char: string): number {
  if (!char) return -1;
  let at = ch;
  for (let i = 0; i < repeat; i++) {
    if (!forward && at <= 0) return -1;
    at = forward ? line.indexOf(char, at + 1) : line.lastIndexOf(char, at - 1);
    if (at === -1) return -1;
  }
  return at;
}

function moveToCharacter(line: string, pos: Pos, repeat: number, forward: boolean, char: string): Pos | null {
  const ch = findCharacter(line, pos.ch, repeat, forward, char);
  return ch === -1 ? null : { line: pos.line, ch };
}

/** Forward paragraph motion, patched like real Vim: past the last paragraph goes to the end of the document, but a count that asks for more fails. */
function paragraph(lines: readonly string[], head: Pos, repeatIn: number, dir: 1 | -1): Pos | null {
  const isEmpty = (i: number) => !lines[i];
  const isBoundary = (i: number) => !isEmpty(i) && isEmpty(i + dir);
  let repeat = repeatIn;
  let i = head.line;
  const max = lines.length - 1;
  while (i >= 0 && i <= max && repeat > 0) {
    if (isBoundary(i)) repeat--;
    i += dir;
  }
  // The last step may end at the edge of the text.
  if (repeat > 1 || (repeat === 1 && !isEmpty(dir > 0 ? max : 0))) return null;
  if (dir > 0 && i > max) return { line: max, ch: lines[max]!.length };
  return { line: i, ch: 0 };
}

/** CodeMirror 6 matchBrackets without a language: plain scan, any bracket type counts for depth. */
function matchBracket(doc: string, offset: number): number | null {
  const brackets = '()[]{}';
  const scan = (pos: number, dir: 1 | -1): number | null => {
    const startCh = dir < 0 ? doc.charAt(pos - 1) : doc.charAt(pos);
    const bracket = brackets.indexOf(startCh);
    if (bracket < 0 || (bracket % 2 === 0) !== dir > 0) return null;
    let depth = 0;
    for (let p = dir > 0 ? pos : pos - 1; dir > 0 ? p < doc.length : p >= 0; p += dir) {
      const found = brackets.indexOf(doc.charAt(p));
      if (found < 0) continue;
      if ((found % 2 === 0) === dir > 0) depth++;
      else if (depth === 1) return p;
      else depth--;
    }
    return null;
  };
  return scan(offset + 1, -1) ?? scan(offset, 1);
}

function toOffset(lines: readonly string[], p: Pos): number {
  let o = 0;
  for (let i = 0; i < p.line; i++) o += lines[i]!.length + 1;
  return o + p.ch;
}

function fromOffset(lines: readonly string[], offset: number): Pos {
  let o = offset;
  for (let i = 0; i < lines.length; i++) {
    const len = lines[i]!.length;
    if (o <= len) return { line: i, ch: o };
    o -= len + 1;
  }
  const last = lines.length - 1;
  return { line: last, ch: lines[last]!.length };
}

/** codemirror-vim uses smartcase for `/`: a pattern with no capital letters ignores case. `*` and `#` always ignore case. */
function makeRegExp(pattern: string, ignoreCase = false): RegExp | null {
  try {
    return new RegExp(pattern, ignoreCase || /^[^A-Z]*$/.test(pattern) ? 'gim' : 'gm');
  } catch {
    return null;
  }
}

/** First match starting at or after `from`, as [start, end]. */
function matchFrom(doc: string, re: RegExp, from: number): [number, number] | null {
  for (let at = from; at <= doc.length; ) {
    re.lastIndex = at;
    const m = re.exec(doc);
    if (!m) return null;
    if (m[0].length > 0 || m.index >= from) return [m.index, m.index + m[0].length];
    at = m.index + 1;
  }
  return null;
}

/** The word `*` and `#` search for (codemirror-vim's expandWordUnderCursor): the keyword at or after the cursor on its line, else the non-blank run there. */
export function wordUnderCursor(text: string, ch: number): { start: number; word: string; keyword: boolean } | null {
  for (const keyword of [true, false]) {
    const seek = keyword ? isWordChar : (c: string) => classOf(c) !== 0;
    let idx = ch;
    while (!seek(text.charAt(idx))) {
      idx++;
      if (idx >= text.length) break;
    }
    if (idx >= text.length) continue;
    const test = keyword ? isWordChar : isWordChar(text.charAt(idx)) ? isWordChar : isPunct;
    let start = idx;
    let end = idx;
    while (start >= 0 && test(text.charAt(start))) start--;
    start++;
    while (end < text.length && test(text.charAt(end))) end++;
    return { start, word: text.slice(start, end), keyword };
  }
  return null;
}

// codemirror-vim's escapeRegex (it leaves `^` alone; its `\-` is undone in src/editor/vimSetup.ts).
const escapeRegex = (s: string) => s.replace(/[.?*+$[\]/\\(){}|]/g, '\\$&');

/** Backward: the last match starting before the cursor, wrapping to the end. */
// Searches on a text the solver froze, remembered (stage 72): each one scans the whole text.
const searchCache = new WeakMap<readonly string[], Map<string, Pos | null>>();
function cachedSearch(lines: readonly string[], dir: string, head: Pos, pattern: string, repeat: number, ignoreCase: boolean, now: () => Pos | null): Pos | null {
  if (!Object.isFrozen(lines)) return now();
  let cache = searchCache.get(lines);
  if (!cache) searchCache.set(lines, (cache = new Map()));
  const key = `${dir}${ignoreCase ? 1 : 0}${head.line},${head.ch},${repeat} ${pattern}`;
  let r = cache.get(key);
  if (r === undefined) {
    r = now();
    cache.set(key, r);
  }
  return r && { line: r.line, ch: r.ch };
}

function searchBackward(lines: readonly string[], head: Pos, pattern: string, repeat: number, ignoreCase: boolean): Pos | null {
  return cachedSearch(lines, 'B', head, pattern, repeat, ignoreCase, () => searchBackwardNow(lines, head, pattern, repeat, ignoreCase));
}

function searchBackwardNow(lines: readonly string[], head: Pos, pattern: string, repeat: number, ignoreCase: boolean): Pos | null {
  const re = makeRegExp(pattern, ignoreCase);
  if (!re) return null;
  const doc = lines.join('\n');
  // The match starts before the cursor. It may go on past it.
  const lastBefore = (limit: number): number | null => {
    let last: number | null = null;
    for (let at = 0; at <= doc.length; ) {
      const m = matchFrom(doc, re, at);
      if (!m || m[0] >= limit) break;
      last = m[0];
      at = Math.max(m[1], m[0] + 1);
    }
    return last;
  };
  let pos = toOffset(lines, head);
  for (let i = 0; i < repeat; i++) {
    const found = lastBefore(pos) ?? lastBefore(Infinity);
    if (found === null) return null;
    pos = found;
  }
  return fromOffset(lines, pos);
}

/** codemirror-vim's findNext, forward. */
function searchForward(lines: readonly string[], head: Pos, pattern: string, repeat: number, ignoreCase = false): Pos | null {
  return cachedSearch(lines, 'F', head, pattern, repeat, ignoreCase, () => searchForwardNow(lines, head, pattern, repeat, ignoreCase));
}

function searchForwardNow(lines: readonly string[], head: Pos, pattern: string, repeat: number, ignoreCase = false): Pos | null {
  const re = makeRegExp(pattern, ignoreCase);
  if (!re) return null;
  const doc = lines.join('\n');
  const pos = toOffset(lines, head);
  let at = pos;
  let found: [number, number] | null = null;
  for (let i = 0; i < repeat; i++) {
    found = matchFrom(doc, re, at);
    if (i === 0 && found && found[0] === pos) found = matchFrom(doc, re, Math.max(found[1], found[0] + 1));
    if (!found) {
      found = matchFrom(doc, re, 0);
      if (!found) return null;
    }
    at = Math.max(found[1], found[0] + 1);
  }
  return found ? fromOffset(lines, found[0]) : null;
}

/** Whether a column is code: not in a string or a comment (Vim's is_ident). */
function isCode(line: string, ch: number): boolean {
  let quote = '';
  let comment = false;
  for (let i = 0; i < ch; i++) {
    const c = line[i]!;
    const prev = line[i - 1] ?? '';
    if (quote) {
      if (c === quote && prev !== '\\') quote = '';
    } else if ((c === '"' || c === "'") && !comment) quote = c;
    else if (comment) {
      if (prev === '*' && c === '/') comment = false;
    } else if (prev === '/' && c === '*') comment = true;
    else if (prev === '/' && c === '/') return false;
  }
  return !quote && !comment;
}

/** Lines that start like a comment (Vim's default 'comments' option). */
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*(\s|$|\/)|#(\s|$)|%|XCOMM|>|-(\s|$))/;

/**
 * Where `gd` goes (a port of Vim's find_decl): the first use of the word as code, above the cursor's line.
 * In a function whose `{` is in column 0 that is its local variable or parameter; anywhere else the
 * search starts at the top of the file. The editor uses this too.
 */
export function findDeclaration(lines: readonly string[], head: Pos, word: string): Pos | null {
  let brace = head.line - 1;
  while (brace >= 0 && !lines[brace]!.startsWith('{')) brace--;
  let top = Math.max(brace, 0);
  if (brace > 0) while (top > 0 && lines[top]!.trim() !== '') top--;
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])${word}(?![\\p{L}\\p{N}_])`, 'gu');
  let found: Pos | null = null;
  for (let line = top; line < head.line; line++) {
    const text = lines[line]!;
    if (COMMENT_LINE.test(text)) continue;
    for (const m of text.matchAll(re)) {
      const code = isCode(text, m.index);
      if (!code && found) return found;
      // Between the blank line and the `{`, the last use counts: the parameter, not the type before it.
      if (code && line >= brace) return found ?? { line, ch: m.index };
      found = code ? { line, ch: m.index } : null;
    }
  }
  return found;
}

function clip(lines: readonly string[], p: Pos): Pos {
  const line = Math.min(Math.max(0, p.line), lines.length - 1);
  const maxCh = lines[line]!.length - 1;
  const ch = Math.min(Math.max(0, p.ch), maxCh);
  return { line, ch: Math.max(ch, 0) };
}

// codemirror-vim keeps the remembered column after j/k, $ and | (moveToColumn).
const STICKY: ReadonlySet<LastMotion> = new Set(['lines', 'eol', 'column']);
export function isSticky(s: CursorState): boolean {
  return STICKY.has(s.lastMotion);
}

/** Apply one motion command in Normal mode. */
export function applyMotion(lines: readonly string[], s: CursorState, cmd: MotionCommand): CursorState {
  const head: Pos = { line: s.line, ch: s.ch };
  const repeat = cmd.count ?? 1;
  let { lastHPos, lastFind, lastSearch, searchBack, searchIgnoreCase, jumps } = s;
  let lastMotion: LastMotion = 'other';
  let next: Pos | null;
  const text = lines[head.line]!;

  switch (cmd.motion) {
    case 'h':
    case 'l':
      next = { line: head.line, ch: head.ch + (cmd.motion === 'l' ? repeat : -repeat) };
      lastMotion = 'chars';
      break;
    case 'j':
    case 'k': {
      let endCh = head.ch;
      if (STICKY.has(s.lastMotion)) endCh = lastHPos;
      else lastHPos = endCh;
      let line = head.line + (cmd.motion === 'j' ? repeat : -repeat);
      line = Math.min(Math.max(line, 0), lines.length - 1);
      lastMotion = 'lines';
      next = line === head.line ? head : { line, ch: endCh };
      break;
    }
    case 'w':
    case 'b':
    case 'e':
      next = moveToWord(lines, head, repeat, cmd.motion !== 'b', cmd.motion === 'e');
      lastMotion = 'words';
      break;
    case 'ge':
    case 'gE':
      // Back to the end of the previous word (codemirror-vim moveByWords, forward false, wordEnd true).
      next = moveToWord(lines, head, repeat, false, true, cmd.motion === 'gE');
      lastMotion = 'words';
      break;
    case '+':
    case '-':
    case '_': {
      // moveByLines with toFirstChar, as patched in vimSetup.ts: clamped to the document,
      // no move at an edge, and _ counts one line less (repeatOffset -1).
      if (!STICKY.has(s.lastMotion)) lastHPos = head.ch;
      const r = cmd.motion === '_' ? repeat - 1 : repeat;
      let line = head.line + (cmd.motion === '-' ? -r : r);
      line = Math.min(Math.max(line, 0), lines.length - 1);
      lastMotion = 'lines';
      if (line === head.line && r !== 0) {
        next = head;
        break;
      }
      const ch = firstNonBlank(lines[line]!);
      lastHPos = ch;
      next = { line, ch };
      break;
    }
    case '<C-d>':
    case '<C-u>': {
      // Half a window, to the first letter of the line (Vim's default, 'startofline'). No move at an edge.
      if (!STICKY.has(s.lastMotion)) lastHPos = head.ch;
      let line = head.line + (cmd.motion === '<C-d>' ? HALF_SCREEN : -HALF_SCREEN);
      line = Math.min(Math.max(line, 0), lines.length - 1);
      lastMotion = 'lines';
      if (line === head.line) {
        next = head;
        break;
      }
      const ch = firstNonBlank(lines[line]!);
      lastHPos = ch;
      next = { line, ch };
      break;
    }
    case '|':
      // moveToColumn: column = count, remembered even past the end of the line.
      next = { line: head.line, ch: repeat - 1 };
      lastHPos = repeat - 1;
      lastMotion = 'column';
      break;
    case 'W':
    case 'B':
    case 'E':
      next = moveToWord(lines, head, repeat, cmd.motion !== 'B', cmd.motion === 'E', true);
      lastMotion = 'words';
      break;
    case '0':
      next = { line: head.line, ch: 0 };
      lastMotion = 'startOfLine';
      break;
    case '^':
      next = { line: head.line, ch: firstNonBlank(text) };
      break;
    case '$':
      if (repeat > 1 && head.line === lines.length - 1) {
        // 2$ on the last line fails, as patched in vimSetup.ts. The column j and k go back to stays.
        if (!STICKY.has(s.lastMotion)) lastHPos = head.ch;
        next = head;
        lastMotion = 'eol';
        break;
      }
      next = { line: head.line + repeat - 1, ch: Infinity };
      lastHPos = Infinity;
      lastMotion = 'eol';
      break;
    case 'gg':
    case 'G': {
      let line = cmd.motion === 'G' ? lines.length - 1 : 0;
      if (cmd.count !== undefined) line = cmd.count - 1;
      line = Math.min(Math.max(line, 0), lines.length - 1);
      next = { line, ch: firstNonBlank(lines[line]!) };
      break;
    }
    case '{':
    case '}':
      next = paragraph(lines, head, repeat, cmd.motion === '}' ? 1 : -1);
      break;
    case '%': {
      let ch = head.ch;
      while (ch < text.length && !'()[]{}'.includes(text.charAt(ch))) ch++;
      if (ch >= text.length) next = null;
      else {
        const m = matchBracket(lines.join('\n'), toOffset(lines, { line: head.line, ch }));
        next = m === null ? null : fromOffset(lines, m);
      }
      break;
    }
    case 'f':
    case 'F': {
      const forward = cmd.motion === 'f';
      lastFind = { forward, increment: 0, char: cmd.char ?? '' };
      next = moveToCharacter(text, head, repeat, forward, cmd.char ?? '') ?? head;
      break;
    }
    case 't':
    case 'T': {
      const forward = cmd.motion === 't';
      const increment = forward ? -1 : 1;
      lastFind = { forward, increment, char: cmd.char ?? '' };
      const end = moveToCharacter(text, head, repeat, forward, cmd.char ?? '');
      next = end ? { line: end.line, ch: end.ch + increment } : null;
      break;
    }
    case ';':
    case ',': {
      const forward = (cmd.motion === ';') === lastFind.forward;
      const increment = (lastFind.increment ? 1 : 0) * (forward ? -1 : 1);
      const end = moveToCharacter(text, { line: head.line, ch: head.ch - increment }, repeat, forward, lastFind.char);
      next = end ? { line: end.line, ch: end.ch + increment } : head;
      break;
    }
    case '/':
    case 'n': {
      if (cmd.motion === '/') {
        // Even an empty / goes forward from now on.
        searchBack = false;
        const typed = searchPattern(cmd.pattern ?? '');
        if (typed) {
          // A broken pattern finds nothing and leaves the last one in place.
          if (!makeRegExp(typed)) {
            next = null;
            break;
          }
          lastSearch = typed;
          searchIgnoreCase = false;
        }
      }
      const pattern = lastSearch;
      next = !pattern ? null : searchBack ? searchBackward(lines, head, pattern, repeat, searchIgnoreCase) : searchForward(lines, head, pattern, repeat, searchIgnoreCase);
      break;
    }
    case '*':
    case '#': {
      // Search the word under (or after) the cursor, as a whole word, ignoring case.
      // codemirror-vim sets the direction first (processSearch), so n follows it even when no word is found.
      searchBack = cmd.motion === '#';
      const w = wordUnderCursor(text, head.ch);
      if (!w) return { ...s, searchBack };
      lastSearch = w.keyword ? `\\b${w.word}\\b` : escapeRegex(w.word);
      searchBack = cmd.motion === '#';
      searchIgnoreCase = true;
      const from = { line: head.line, ch: w.start };
      next = searchBack ? searchBackward(lines, from, lastSearch, repeat, true) : searchForward(lines, from, lastSearch, repeat, true);
      break;
    }
    case '<C-o>':
    case '<C-i>': {
      const walk = walkJumps(jumps, head, cmd.motion === '<C-o>' ? -repeat : repeat);
      jumps = walk.list;
      if (!walk.to) return { ...s, jumps };
      next = walk.to;
      break;
    }
    case 'gd': {
      const w = wordUnderCursor(text, head.ch);
      if (!w?.keyword) return s;
      // Vim remembers this place, and the word as the last search, even when it finds nothing.
      const after = { ...s, jumps: pushJump(jumps, head), lastSearch: `\\b${w.word}\\b`, searchBack: false, searchIgnoreCase: false };
      const to = findDeclaration(lines, head, w.word);
      return to ? { ...after, ...to, lastMotion } : after;
    }
  }
  if (!next) return { ...s, lastHPos, lastMotion, lastFind, lastSearch, searchBack, searchIgnoreCase, jumps };
  if (JUMPS.has(cmd.motion)) jumps = pushJump(jumps, head);
  const p = clip(lines, next);
  return { line: p.line, ch: p.ch, lastHPos, lastMotion, lastFind, lastSearch, searchBack, searchIgnoreCase, jumps };
}

/** Result of feeding keys to the motion parser. */
export type ParseResult =
  | { status: 'pending' }
  | { status: 'motion'; cmd: MotionCommand }
  | { status: 'other' }; // a complete key that is not a motion (e.g. <Esc>)

const SINGLE: Record<string, MotionName> = {
  h: 'h', j: 'j', k: 'k', l: 'l', w: 'w', b: 'b', e: 'e', W: 'W', B: 'B', E: 'E', '0': '0', '^': '^', $: '$',
  G: 'G', '{': '{', '}': '}', '%': '%', ';': ';', ',': ',', n: 'n', '*': '*', '#': '#', _: '_', '+': '+', '-': '-', '|': '|', '<C-d>': '<C-d>', '<C-u>': '<C-u>',
  '<C-o>': '<C-o>', '<C-i>': '<C-i>',
};

/** What stands in a prompt after these keys, or null once it is given up (Esc, or Backspace when it is empty). */
function promptText(keys: readonly Key[]): string | null {
  let text = '';
  for (const k of keys) {
    if (k === '<Esc>' || (k === '<BS>' && text === '')) return null;
    if (k === '<BS>') text = text.slice(0, -1);
    else if (k !== '<CR>') text += k === '<Space>' ? ' ' : k;
  }
  return text;
}

/** Parse a (partial) motion command: [count] motion. */
export function parseMotion(keys: readonly Key[]): ParseResult {
  let i = 0;
  let digits = '';
  while (i < keys.length && /^[0-9]$/.test(keys[i]!) && !(digits === '' && keys[i] === '0')) digits += keys[i++];
  const count = digits ? Number(digits) : undefined;
  const withCount = (cmd: MotionCommand): MotionCommand => (count === undefined ? cmd : { ...cmd, count });
  if (i >= keys.length) return { status: 'pending' };
  const k = keys[i]!;
  const rest = keys.slice(i + 1);
  if (k === 'g') {
    if (rest.length === 0) return { status: 'pending' };
    if (rest[0] === 'g') return { status: 'motion', cmd: withCount({ motion: 'gg' }) };
    if (rest[0] === 'd') return { status: 'motion', cmd: withCount({ motion: 'gd' }) };
    if (rest[0] === 'e' || rest[0] === 'E') return { status: 'motion', cmd: withCount({ motion: rest[0] === 'e' ? 'ge' : 'gE' }) };
    return { status: 'other' };
  }
  if (k === 'f' || k === 'F' || k === 't' || k === 'T') {
    if (rest.length === 0) return { status: 'pending' };
    const c = rest[0] === '<Space>' ? ' ' : rest[0]!;
    return c.length === 1 ? { status: 'motion', cmd: withCount({ motion: k, char: c }) } : { status: 'other' };
  }
  if (k === '/') {
    const pattern = promptText(rest);
    if (pattern === null) return { status: 'other' };
    if (rest.at(-1) !== '<CR>') return { status: 'pending' };
    return { status: 'motion', cmd: withCount({ motion: '/', pattern }) };
  }
  const m = SINGLE[k];
  return m ? { status: 'motion', cmd: withCount({ motion: m }) } : { status: 'other' };
}

export { samePos };

/** One step of a replay or simulation: the state after a key. */
export interface Frame {
  text: readonly string[];
  cursor: Pos;
  mode: 'normal' | 'insert' | 'prompt' | 'confirm' | 'visual' | 'visual line' | 'visual block';
  /** Text typed into the `:` or `/` prompt, when it is open. */
  prompt?: string;
  /** True if `:wq` ran on this key. */
  wq?: boolean;
  /** What the clipboard holds, in levels that use it. */
  clipboard?: string;
}

/**
 * Simulate motion-only keys. Frame 0 is the start; frame i is after key i.
 * Keys that are part of an unfinished command leave the cursor where it is.
 */
export function simulate(lines: readonly string[], start: Pos, keys: readonly Key[]): Frame[] {
  let s = initialCursor(start);
  let pending: Key[] = [];
  const frames: Frame[] = [{ text: lines, cursor: start, mode: 'normal' }];
  for (const k of keys) {
    pending = [...pending, k];
    const r = parseMotion(pending);
    let prompt: string | undefined;
    if (r.status === 'motion') {
      s = applyMotion(lines, s, r.cmd);
      pending = [];
    } else if (r.status === 'other') pending = [];
    else {
      const slash = pending.indexOf('/');
      if (slash !== -1) prompt = '/' + (promptText(pending.slice(slash + 1)) ?? '');
    }
    frames.push({
      text: lines,
      cursor: { line: s.line, ch: s.ch },
      mode: prompt !== undefined ? 'prompt' : 'normal',
      ...(prompt !== undefined ? { prompt } : {}),
    });
  }
  return frames;
}

/** Convenience for tests: apply keys and return the final state. */
export function applyKeys(lines: readonly string[], s0: CursorState, keys: readonly Key[]): CursorState {
  let s = s0;
  let pending: Key[] = [];
  for (const k of keys) {
    pending = [...pending, k];
    const r = parseMotion(pending);
    if (r.status === 'motion') s = applyMotion(lines, s, r.cmd);
    if (r.status !== 'pending') pending = [];
  }
  return s;
}
