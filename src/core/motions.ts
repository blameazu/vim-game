import type { Key, Pos } from './types';

/**
 * A pure model of the Normal-mode motions used by the game.
 *
 * It is a faithful port of @replit/codemirror-vim-core (moveByCharacters,
 * moveByLines, moveToWord/findWord, moveToStartOfLine, moveToEol and
 * clipCursorToContent), plus the game's patch that makes `j`/`k` stop at the
 * last/first line like real Vim (see src/editor/vimSetup.ts).
 *
 * Playwright compares this model against the real editor (e2e/motions.spec.ts).
 */

export type LastMotion = 'none' | 'chars' | 'lines' | 'words' | 'startOfLine' | 'eol' | 'other';

export interface CursorState {
  line: number;
  ch: number;
  /** vim.lastHPos: the remembered column for j/k. Infinity after `$`. */
  lastHPos: number;
  lastMotion: LastMotion;
}

export const MOTION_KEYS = ['h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '$'] as const;

export function initialCursor(pos: Pos): CursorState {
  return { line: pos.line, ch: pos.ch, lastHPos: -1, lastMotion: 'none' };
}

// Same definition codemirror-vim uses for CodeMirror.isWordChar.
const WORD_CHAR = /[\w\p{Alphabetic}\p{Number}_]/u;
const isWordChar = (c: string) => c !== '' && WORD_CHAR.test(c);
const isPunct = (c: string) => c !== '' && !isWordChar(c) && !/\s/.test(c);
const WORD_TESTS = [isWordChar, isPunct];

interface Word {
  from: number;
  to: number;
  line: number;
}

function findWord(lines: readonly string[], cur: Pos, forward: boolean, emptyLineIsWord: boolean): Word | null {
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
      for (let i = 0; i < WORD_TESTS.length && !foundWord; ++i) {
        const test = WORD_TESTS[i]!;
        if (test(line.charAt(pos))) {
          wordStart = pos;
          while (pos !== stop && test(line.charAt(pos))) pos += dir;
          wordEnd = pos;
          foundWord = wordStart !== wordEnd;
          if (wordStart === cur.ch && lineNum === cur.line && wordEnd === wordStart + dir) {
            // Started at the end of a word. Find the next one.
            continue;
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

function moveToWord(lines: readonly string[], start: Pos, forward: boolean, wordEnd: boolean): Pos | null {
  let repeat = 1;
  if ((forward && !wordEnd) || (!forward && wordEnd)) repeat++;
  const emptyLineIsWord = !(forward && wordEnd);
  const words: Word[] = [];
  let cur = start;
  for (let i = 0; i < repeat; i++) {
    const word = findWord(lines, cur, forward, emptyLineIsWord);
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
    if (!shortCircuit && (firstWord.from !== start.ch || firstWord.line !== start.line)) {
      lastWord = words.pop();
    }
    return lastWord ? { line: lastWord.line, ch: lastWord.from } : null;
  }
  if (forward && wordEnd) return lastWord ? { line: lastWord.line, ch: lastWord.to - 1 } : null;
  return lastWord ? { line: lastWord.line, ch: lastWord.from } : null;
}

function clip(lines: readonly string[], p: Pos): Pos {
  const line = Math.min(Math.max(0, p.line), lines.length - 1);
  const text = lines[line]!;
  const maxCh = text.length - 1;
  const ch = Math.min(Math.max(0, p.ch), maxCh);
  return { line, ch: Math.max(ch, 0) };
}

const STICKY: ReadonlySet<LastMotion> = new Set(['lines', 'eol']);

/** Apply one key in Normal mode. Keys that are not motions leave the state unchanged. */
export function applyKey(lines: readonly string[], s: CursorState, key: Key): CursorState {
  const head: Pos = { line: s.line, ch: s.ch };
  let lastHPos = s.lastHPos;
  let lastMotion: LastMotion;
  let next: Pos | null;

  switch (key) {
    case 'h':
    case 'l':
      next = { line: head.line, ch: head.ch + (key === 'l' ? 1 : -1) };
      lastMotion = 'chars';
      break;
    case 'j':
    case 'k': {
      let endCh = head.ch;
      if (STICKY.has(s.lastMotion)) endCh = lastHPos;
      else lastHPos = endCh;
      const line = head.line + (key === 'j' ? 1 : -1);
      lastMotion = 'lines';
      // Game patch: like real Vim, j/k do nothing at the last/first line.
      next = line < 0 || line >= lines.length ? head : { line, ch: endCh };
      break;
    }
    case 'w':
    case 'b':
    case 'e':
      next = moveToWord(lines, head, key !== 'b', key === 'e');
      lastMotion = 'words';
      break;
    case '0':
      next = { line: head.line, ch: 0 };
      lastMotion = 'startOfLine';
      break;
    case '$':
      next = { line: head.line, ch: Infinity };
      lastHPos = Infinity;
      lastMotion = 'eol';
      break;
    default:
      return s;
  }
  if (!next) return { ...s, lastHPos, lastMotion };
  const p = clip(lines, next);
  return { line: p.line, ch: p.ch, lastHPos, lastMotion };
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.line === b.line && a.ch === b.ch;
}

export interface Frame {
  pos: Pos;
  /** Number of goals reached after this frame. */
  goalsDone: number;
}

/**
 * Simulate a key sequence on a level. Frame 0 is the start; frame i is after key i.
 * A goal counts only when the cursor lands on it while it is the current goal.
 */
export function simulate(
  lines: readonly string[],
  start: Pos,
  goals: readonly Pos[],
  keys: readonly Key[],
): Frame[] {
  let s = initialCursor(start);
  let done = 0;
  const frames: Frame[] = [{ pos: start, goalsDone: 0 }];
  for (const k of keys) {
    s = applyKey(lines, s, k);
    const pos = { line: s.line, ch: s.ch };
    if (done < goals.length && samePos(pos, goals[done]!)) done++;
    frames.push({ pos, goalsDone: done });
  }
  return frames;
}
