import type { Key, Pos } from './types';
import { solveToFinish } from './solver';

/**
 * Edit rounds for endless practice (stage 30): a clean text is spoiled in a way
 * one edit command fixes (a doubled letter for `x`, a stray line for `dd`, ...).
 * The player edits it back. The suggested path is the shortest motion (from the
 * solver, with the open motions) to a place where the edit works, plus the edit
 * itself, choosing the cheapest place and the cheapest open edit.
 */

/** Edit moves in the order they open. The first `EDIT_START` are open from the beginning. */
export const EDIT_LADDER = ['x', 'dd', 'r', 'A', 'dw', 'cw', 'D', 'o', 'I', 'J', 'ciw', 'daw', 'O', 'ci"'] as const;
export type EditSkill = (typeof EDIT_LADDER)[number];
export const EDIT_START = 3;

/** Names in the allowed list (as the command gate knows them) that each edit move needs. */
export const EDIT_ALLOWED: Record<EditSkill, readonly string[]> = {
  x: ['x'],
  dd: ['dd'],
  r: ['r'],
  A: ['A'],
  dw: ['d'],
  cw: ['c'],
  D: ['D'],
  o: ['o'],
  I: ['I'],
  J: ['J'],
  ciw: ['c', 'iw'],
  daw: ['d', 'aw'],
  O: ['O'],
  'ci"': ['c', 'i"'],
};

/** One way to fix a spoiled text: where it can start and the keys from there. */
interface Fix {
  skill: EditSkill;
  /** Keys for the edit at a position, or null where this fix does not work. */
  at: (p: Pos) => Key[] | null;
}

interface Task {
  text: string[];
  target: string[];
  fixes: Fix[];
}

type Maker = (clean: readonly string[], random: () => number) => Task | null;

const pick = <T>(list: readonly T[], random: () => number): T | undefined => list[Math.floor(random() * list.length)];
const typed = (s: string): Key[] => [...s].map((c) => (c === ' ' ? '<Space>' : c));

interface Word {
  line: number;
  start: number;
  word: string;
}

/** Words of letters only (3 or more), so `w`, `e` and `iw` all see the same word. */
function words(lines: readonly string[]): Word[] {
  const out: Word[] = [];
  lines.forEach((text, line) => {
    for (const m of text.matchAll(/[A-Za-z]{3,}/g)) {
      const start = m.index!;
      const before = text[start - 1];
      const after = text[start + m[0].length];
      // Whole keyword words only: no digit or _ glued on.
      if ((before && /\w/.test(before)) || (after && /\w/.test(after))) continue;
      out.push({ line, start, word: m[0] });
    }
  });
  return out;
}

const replaceLine = (lines: readonly string[], i: number, text: string) => lines.map((l, j) => (j === i ? text : l));
const indentOf = (s: string) => s.length - s.trimStart().length;

/** Short words to spoil with: unlike any real word at the same letters. */
const FILLER = ['zap', 'quo', 'vex', 'jib', 'kudo', 'yawn', 'fizz', 'gulp', 'oxbow', 'nymph', 'squib', 'wombat'];
const JUNK_LINES = ['TODO remove me', 'console.log("here");', 'xxx', 'print(debug)', '# old note'];
const NEW_LINES = ['done();', 'return;', 'x = 1', 'break;', 'end'];

function unlike(word: string, random: () => number): string | null {
  const ok = FILLER.filter((f) => f.length >= 3 && f.length <= Math.max(3, word.length + 1) && [...f].every((c, i) => c.toLowerCase() !== word[i]?.toLowerCase()) && f.at(-1) !== word.at(-1)?.toLowerCase());
  return pick(ok, random) ?? null;
}

const MAKERS: Record<EditSkill, Maker> = {
  // A doubled letter: delete either copy.
  x: (clean, random) => {
    const w = pick(words(clean), random);
    if (!w) return null;
    const i = Math.floor(random() * w.word.length);
    const p = w.start + i;
    const line = clean[w.line]!;
    const text = replaceLine(clean, w.line, line.slice(0, p) + line[p] + line.slice(p));
    const spoiled = text[w.line]!;
    const c = line[p]!;
    let a = p;
    let b = p + 1;
    while (a > 0 && spoiled[a - 1] === c) a--;
    while (b + 1 < spoiled.length && spoiled[b + 1] === c) b++;
    return { text, target: [...clean], fixes: [{ skill: 'x', at: (q) => (q.line === w.line && q.ch >= a && q.ch <= b ? ['x'] : null) }] };
  },
  // A stray line.
  dd: (clean, random) => {
    if (clean.length < 2) return null;
    const i = 1 + Math.floor(random() * (clean.length - 1));
    const junk = pick(JUNK_LINES.filter((j) => j !== clean[i - 1] && j !== clean[i]), random)!;
    const text = [...clean.slice(0, i), junk, ...clean.slice(i)];
    return { text, target: [...clean], fixes: [{ skill: 'dd', at: (q) => (q.line === i ? ['d', 'd'] : null) }] };
  },
  // A wrong letter.
  r: (clean, random) => {
    const w = pick(words(clean), random);
    if (!w) return null;
    const p = w.start + Math.floor(random() * w.word.length);
    const line = clean[w.line]!;
    const right = line[p]!;
    const wrong = pick([...'qzxjkvwy'].filter((c) => c !== right.toLowerCase() && c !== line[p - 1] && c !== line[p + 1]), random)!;
    const text = replaceLine(clean, w.line, line.slice(0, p) + wrong + line.slice(p + 1));
    return { text, target: [...clean], fixes: [{ skill: 'r', at: (q) => (q.line === w.line && q.ch === p ? ['r', right] : null) }] };
  },
  // The last sign of a line is missing.
  A: (clean, random) => {
    const lines = clean.map((_, i) => i).filter((i) => clean[i]!.trimEnd() === clean[i] && clean[i]!.trim().length >= 3 && /[;,.:)\]}]$/.test(clean[i]!));
    const i = pick(lines, random);
    if (i === undefined) return null;
    const line = clean[i]!;
    const text = replaceLine(clean, i, line.slice(0, -1));
    return { text, target: [...clean], fixes: [{ skill: 'A', at: (q) => (q.line === i ? ['A', line.at(-1)!, '<Esc>'] : null) }] };
  },
  // A word typed twice: `dw` from the start of either copy, `daw` from anywhere in one.
  dw: (clean, random) => doubled(clean, random),
  daw: (clean, random) => doubled(clean, random),
  // A wrong word: `cw` from its start, `ciw` from anywhere in it.
  cw: (clean, random) => wrongWord(clean, random),
  ciw: (clean, random) => wrongWord(clean, random),
  // Junk at the end of a line.
  D: (clean, random) => {
    const lines = clean.map((_, i) => i).filter((i) => clean[i]!.trim().length > 0 && !clean[i]!.endsWith(' '));
    const i = pick(lines, random);
    if (i === undefined) return null;
    const line = clean[i]!;
    const tail = pick([' // fix me', ' xx', ' # old', ' ???'], random)!;
    const text = replaceLine(clean, i, line + tail);
    return { text, target: [...clean], fixes: [{ skill: 'D', at: (q) => (q.line === i && q.ch === line.length ? ['D'] : null) }] };
  },
  // A line is missing: `o` from the line above, `O` from the line below.
  o: (clean, random) => missingLine(clean, random),
  O: (clean, random) => missingLine(clean, random),
  // Comment a line out.
  I: (clean, random) => {
    const lines = clean.map((_, i) => i).filter((i) => clean[i]!.trim().length > 0);
    const i = pick(lines, random);
    if (i === undefined) return null;
    const line = clean[i]!;
    const mark = pick(['// ', '# '], random)!;
    const n = indentOf(line);
    const target = replaceLine(clean, i, line.slice(0, n) + mark + line.slice(n));
    return { text: [...clean], target, fixes: [{ skill: 'I', at: (q) => (q.line === i ? ['I', ...typed(mark), '<Esc>'] : null) }] };
  },
  // A line broken in two: join it back.
  J: (clean, random) => {
    const spots: { i: number; k: number }[] = [];
    clean.forEach((line, i) => {
      for (let k = indentOf(line) + 1; k < line.length - 1; k++) if (line[k] === ' ' && line[k - 1] !== ' ' && /[A-Za-z0-9"'(]/.test(line[k + 1]!)) spots.push({ i, k });
    });
    const s = pick(spots, random);
    if (!s) return null;
    const line = clean[s.i]!;
    const text = [...clean.slice(0, s.i), line.slice(0, s.k), line.slice(s.k + 1), ...clean.slice(s.i + 1)];
    return { text, target: [...clean], fixes: [{ skill: 'J', at: (q) => (q.line === s.i ? ['J'] : null) }] };
  },
  // Wrong text in quotes.
  'ci"': (clean, random) => {
    const found: { i: number; from: number; to: number }[] = [];
    clean.forEach((line, i) => {
      for (const m of line.matchAll(/"([^"]+)"/g)) found.push({ i, from: m.index! + 1, to: m.index! + 1 + m[1]!.length });
    });
    const f = pick(found, random);
    if (!f) return null;
    const line = clean[f.i]!;
    const inside = line.slice(f.from, f.to);
    const wrong = unlike(inside.replace(/\W/g, ''), random) ?? 'zap';
    const text = replaceLine(clean, f.i, line.slice(0, f.from) + wrong + line.slice(f.to));
    const end = f.from + wrong.length;
    return { text, target: [...clean], fixes: [{ skill: 'ci"', at: (q) => (q.line === f.i && q.ch >= f.from && q.ch < end ? ['c', 'i', '"', ...typed(inside), '<Esc>'] : null) }] };
  },
};

function doubled(clean: readonly string[], random: () => number): Task | null {
  // The word is followed by one space and then a word, so `dw` and `daw` take exactly the word and that space.
  const list = words(clean).filter((w) => {
    const line = clean[w.line]!;
    const end = w.start + w.word.length;
    return line[end] === ' ' && /\w/.test(line[end + 1] ?? '');
  });
  const w = pick(list, random);
  if (!w) return null;
  const line = clean[w.line]!;
  const n = w.word.length;
  const text = replaceLine(clean, w.line, line.slice(0, w.start) + w.word + ' ' + line.slice(w.start));
  const starts = [w.start, w.start + n + 1];
  const inCopy = (q: Pos) => q.line === w.line && starts.some((s) => q.ch >= s && q.ch < s + n);
  return {
    text,
    target: [...clean],
    fixes: [
      { skill: 'dw', at: (q) => (q.line === w.line && starts.includes(q.ch) ? ['d', 'w'] : null) },
      { skill: 'daw', at: (q) => (inCopy(q) ? ['d', 'a', 'w'] : null) },
    ],
  };
}

function wrongWord(clean: readonly string[], random: () => number): Task | null {
  const list = words(clean).filter((w) => w.word.length <= 6);
  const w = pick(list, random);
  if (!w) return null;
  const wrong = unlike(w.word, random);
  if (!wrong) return null;
  const line = clean[w.line]!;
  const text = replaceLine(clean, w.line, line.slice(0, w.start) + wrong + line.slice(w.start + w.word.length));
  const end = w.start + wrong.length;
  return {
    text,
    target: [...clean],
    fixes: [
      { skill: 'cw', at: (q) => (q.line === w.line && q.ch === w.start ? ['c', 'w', ...typed(w.word), '<Esc>'] : null) },
      { skill: 'ciw', at: (q) => (q.line === w.line && q.ch >= w.start && q.ch < end ? ['c', 'i', 'w', ...typed(w.word), '<Esc>'] : null) },
    ],
  };
}

function missingLine(clean: readonly string[], random: () => number): Task | null {
  // Unindented neighbors that do not open a block, so the new line gets no indent from the editor.
  const plain = (s: string | undefined) => s !== undefined && s.trim().length > 0 && indentOf(s) === 0 && !/[{:([]$/.test(s);
  const spots = clean.map((_, i) => i).filter((i) => plain(clean[i]) && plain(clean[i + 1]));
  const i = pick(spots, random);
  if (i === undefined) return null;
  const add = pick(NEW_LINES.filter((n) => n !== clean[i] && n !== clean[i + 1]), random)!;
  const target = [...clean.slice(0, i + 1), add, ...clean.slice(i + 1)];
  return {
    text: [...clean],
    target,
    fixes: [
      { skill: 'o', at: (q) => (q.line === i ? ['o', ...typed(add), '<Esc>'] : null) },
      { skill: 'O', at: (q) => (q.line === i + 1 ? ['O', ...typed(add), '<Esc>'] : null) },
    ],
  };
}

export interface EditRound {
  text: string[];
  target: string[];
  start: Pos;
  /** Where the suggested edit starts. */
  at: Pos;
  /** Suggested keys: the shortest motion, then the edit. */
  best: Key[];
  /** The edit move the suggestion uses. */
  skill: EditSkill;
}

/**
 * An edit round for `focus`, on one of `texts`, using only open moves and open
 * edits. Null when no text suits the edit (the caller picks another focus).
 */
export function makeEditRound(
  texts: readonly (readonly string[])[],
  focus: EditSkill,
  openEdits: readonly EditSkill[],
  motions: readonly string[],
  random: () => number,
): EditRound | null {
  const allowed = editAllowed(openEdits, motions);
  for (let tries = 0; tries < 12; tries++) {
    const clean = texts[Math.floor(random() * texts.length)]!;
    const task = MAKERS[focus](clean, random);
    if (!task) continue;
    // Only the focus move's fix: the round is there to practice it (another open edit may be as short; any way counts).
    const fixes = task.fixes.filter((f) => f.skill === focus);
    if (fixes.length === 0) continue;
    const spots: Pos[] = [];
    task.text.forEach((l, line) => {
      for (let ch = 0; ch < Math.max(1, l.length); ch++) if (l[ch] !== ' ') spots.push({ line, ch });
    });
    const start = spots[Math.floor(random() * spots.length)]!;
    const keysAt = (p: Pos): Key[] | null => {
      let best: Key[] | null = null;
      for (const f of fixes) {
        const k = f.at(p);
        if (k && (!best || k.length < best.length)) best = k;
      }
      return best;
    };
    const sol = solveToFinish(task.text, start, (p) => keysAt(p)?.length ?? null, allowed, { maxStates: 60_000 });
    if (!sol || sol.keys.length === 0) continue;
    const edit = keysAt(sol.at)!;
    return { text: task.text, target: task.target, start, at: sol.at, best: [...sol.keys, ...edit], skill: focus };
  }
  return null;
}

/** Commands an edit round allows: the open motions, the open edits, `i` and `a` to type anywhere, and `u` to take a mistake back. */
export function editAllowed(openEdits: readonly EditSkill[], motions: readonly string[]): string[] {
  return [...new Set([...motions, ...openEdits.flatMap((s) => EDIT_ALLOWED[s]), 'i', 'a', 'u'])];
}
