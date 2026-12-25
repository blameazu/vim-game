import type { Key, Pos } from './types';
import { splitCommands } from './commands';
import { solveToFinish } from './solver';
import type { EditSkill } from './endlessData';

export { EDIT_LADDER, EDIT_START, type EditSkill } from './endlessData';

/**
 * Edit rounds for endless practice (stage 30): a clean text is spoiled in a way
 * one edit command fixes (a doubled letter for `x`, a stray line for `dd`, ...).
 * The player edits it back. The suggested path is the shortest motion (from the
 * solver, with the open motions) to a place where the edit works, plus the edit
 * itself, choosing the cheapest place and the cheapest open edit.
 */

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
  // Ctrl-a also stands for Ctrl-x: one changes a number up, the other down.
  '<C-a>': ['<C-a>', '<C-x>', 'count'],
  '<C-v>': ['<C-v>', 'I', 'd', 'count'],
  '~': ['~'],
  // >> also stands for <<: more indent or less.
  '>>': ['>>', '<<'],
  C: ['C'],
  // gU also stands for gu: a word in capitals or not.
  gU: ['gU', 'gu', 'iw'],
  // Any bracket: ( [ {.
  'ci(': ['c', 'i(', 'i[', 'i{'],
  // Stage 87: one change in several places.
  '.': ['A', '.'],
  'n.': ['/', 'n', 'c', '.'],
  q: ['q', '@', '@@', 'I', 'A', 'count'],
  cgn: ['*', '/', 'c', 'gn', '.'],
  // Stage 120: everyday edits. P stands with p: on the other line of the two, it puts above.
  xp: ['x', 'p'],
  ddp: ['dd', 'p', 'P'],
  yyp: ['yy', 'p', 'P'],
  S: ['S', 'cc'],
  'da"': ['d', 'a"'],
  // Stage 148: a whole block.
  dap: ['d', 'ap'],
};

/** Edits whose fix changes several places: the fix may start right where the cursor is. */
const SEVERAL: ReadonlySet<EditSkill> = new Set(['.', 'n.', 'q', 'cgn']);

/** One way to fix a spoiled text: where it can start and the keys from there. */
export interface Fix {
  skill: EditSkill;
  /** Keys for the edit at a position, or null where this fix does not work. */
  at: (p: Pos) => Key[] | null;
}

export interface Task {
  text: string[];
  target: string[];
  fixes: Fix[];
}

type Maker = (clean: readonly string[], random: () => number) => Task | null;

const pick = <T>(list: readonly T[], random: () => number): T | undefined => list[Math.floor(random() * list.length)];
export const typed = (s: string): Key[] => [...s].map((c) => (c === ' ' ? '<Space>' : c));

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
/** Notes of two or three lines left over in a file, written as comments in the text's own language (dap rounds, stage 148). */
const JUNK_NOTES: readonly (readonly string[])[] = [
  ['old version below', 'remove after the release'],
  ['TODO: ask Sam first', 'keep for now', 'see the old ticket'],
  ['debug only', 'do not ship this'],
  ['notes from the meeting', 'nothing decided yet'],
  ['temporary fix', 'delete me', 'really, delete me'],
];

function unlike(word: string, random: () => number): string | null {
  const ok = FILLER.filter((f) => f.length >= 3 && f.length <= Math.max(3, word.length + 1) && [...f].every((c, i) => c.toLowerCase() !== word[i]?.toLowerCase()) && f.at(-1) !== word.at(-1)?.toLowerCase());
  return pick(ok, random) ?? null;
}

/**
 * Short code with one name used three times or more, and lines in a row that end in ; (stage 87).
 * Rounds that rename in several places use these, not the other texts: few of those repeat a name.
 */
export const REPEAT_TEXTS: readonly (readonly string[])[] = [
  ['const user = load(id);', 'user.name = name;', 'user.mail = mail;', 'save(user);'],
  ['let count = 0;', 'count += step;', 'count += step;', 'print(count);'],
  ['const price = base * 2;', 'const tax = price / 10;', 'const sum = price + tax;', 'show(price, sum);'],
  ['items.push(first);', 'items.push(second);', 'items.sort();', 'return items;'],
  ['let path = root + "/";', 'path = path + name;', 'open(path);', 'log(path);'],
  ['def greet(name):', '    text = "hi " + name', '    print(text)', '    return name'],
  ['if (ready) {', '  start(ready);', '  wait(ready);', '}'],
  ['const list = [];', 'list.push(a);', 'list.push(b);', 'draw(list);'],
  ['let speed = 10;', 'speed = speed * 2;', 'move(speed);', 'stop();'],
  ['const total = sum(rows);', 'const mean = total / rows.length;', 'report(total, mean);'],
];

/** Short lists: each line gets the same two changes, which one . cannot repeat (a macro can). */
export const LIST_TEXTS: readonly (readonly string[])[] = [
  ['red', 'green', 'blue', 'gold'],
  ['apple', 'pear', 'plum'],
  ['north', 'south', 'east', 'west'],
  ['alpha', 'beta', 'gamma'],
  ['mon', 'tue', 'wed', 'thu', 'fri'],
  ['ana', 'bo', 'cy', 'dee'],
];

/** A name used three times or more in a text, as a whole word, with all its places. */
function repeated(lines: readonly string[]): { word: string; at: Pos[] }[] {
  const seen = new Map<string, Pos[]>();
  lines.forEach((text, line) => {
    for (const m of text.matchAll(/[A-Za-z]{3,}/g)) {
      const before = text[m.index! - 1];
      const after = text[m.index! + m[0].length];
      if ((before && /\w/.test(before)) || (after && /\w/.test(after))) continue;
      seen.set(m[0], [...(seen.get(m[0]) ?? []), { line, ch: m.index! }]);
    }
  });
  return [...seen].filter(([, at]) => at.length >= 3).map(([word, at]) => ({ word, at }));
}

/** A name written wrong in all its places (as if a rename went wrong): the round puts it back everywhere. */
export function renamed(random: () => number): { text: string[]; target: string[]; wrong: string; right: string; at: Pos[] } | null {
  const clean = pick(REPEAT_TEXTS, random)!;
  const r = pick(repeated(clean), random);
  if (!r) return null;
  const wrong = unlike(r.word, random);
  if (!wrong) return null;
  const text = clean.map((l) => l.replace(new RegExp(`\\b${r.word}\\b`, 'g'), wrong));
  // The wrong name must be found only where it was put, even inside other words or in other case.
  const found = text.join('\n').toLowerCase().split(wrong.toLowerCase()).length - 1;
  if (found !== r.at.length) return null;
  // The places in the changed text: a name of another length moves the ones after it on the same line.
  const at = r.at.map((a) => ({ line: a.line, ch: a.ch + r.at.filter((o) => o.line === a.line && o.ch < a.ch).length * (wrong.length - r.word.length) }));
  return { text, target: [...clean], wrong, right: r.word, at };
}

/** Edits whose rounds bring their own texts (a repeated name, a list): they cannot be made on the player's text (stage 104). */
export const OWN_TEXTS: ReadonlySet<EditSkill> = new Set(['.', 'n.', 'q', 'cgn']);

/** A spoiled text and the fixes its own maker knows (stage 141 adds other ways to it). */
export const spoil = (skill: EditSkill, clean: readonly string[], random: () => number): Task | null => MAKERS[skill](clean, random);

const MAKERS: Record<EditSkill, Maker> = {
  // The same sign is missing at the end of three or four lines in a row: A once, then j and . (stage 87).
  '.': (_clean, random) => {
    const clean = pick(REPEAT_TEXTS, random)!;
    const runs: { i: number; n: number; sign: string }[] = [];
    for (let i = 0; i < clean.length; i++) {
      const sign = clean[i]!.at(-1)!;
      if (!/[;,]/.test(sign)) continue;
      let n = 1;
      while (i + n < clean.length && n < 4 && clean[i + n]!.at(-1) === sign) n++;
      if (n >= 3) runs.push({ i, n, sign });
    }
    const r = pick(runs, random);
    if (!r) return null;
    const text = clean.map((l, j) => (j >= r.i && j < r.i + r.n ? l.slice(0, -1) : l));
    const rest = (step: Key): Key[] => Array.from({ length: r.n - 1 }, () => [step, '.'] as Key[]).flat();
    return {
      text,
      target: [...clean],
      fixes: [{ skill: '.', at: (q) => (q.line === r.i ? ['A', r.sign, '<Esc>', ...rest('j')] : q.line === r.i + r.n - 1 ? ['A', r.sign, '<Esc>', ...rest('k')] : null) }],
    };
  },
  // A name is wrong everywhere: search it, change one, then n and . for each of the others (stage 87).
  'n.': (_clean, random) => {
    const r = renamed(random);
    if (!r) return null;
    const keys: Key[] = ['/', ...typed(r.wrong), '<CR>', 'c', 'w', ...typed(r.right), '<Esc>', ...Array.from({ length: r.at.length - 1 }, () => ['n', '.'] as Key[]).flat()];
    return { text: r.text, target: r.target, fixes: [{ skill: 'n.', at: () => keys }] };
  },
  // The same: cgn changes the next match, and . alone does the others (stage 87).
  cgn: (_clean, random) => {
    const r = renamed(random);
    if (!r) return null;
    const dots: Key[] = Array(r.at.length - 1).fill('.');
    const change: Key[] = ['c', 'g', 'n', ...typed(r.right), '<Esc>', ...dots];
    const on = (q: Pos) => r.at.some((a) => a.line === q.line && q.ch >= a.ch && q.ch < a.ch + r.wrong.length);
    return {
      text: r.text,
      target: r.target,
      fixes: [
        // On the name, * searches it; from anywhere, / does.
        { skill: 'cgn', at: (q) => (on(q) ? ['*', ...change] : ['/', ...typed(r.wrong), '<CR>', ...change]) },
      ],
    };
  },
  // Each line of a list needs quotes and a comma: record it once on the first line, then play it on the others (stage 87).
  q: (_clean, random) => {
    const list = pick(LIST_TEXTS, random)!;
    const target = list.map((w) => `"${w}",`);
    const n = list.length;
    const keys: Key[] = ['q', 'a', 'I', '"', '<Esc>', 'A', '"', ',', '<Esc>', 'j', 'q', ...(n - 1 > 1 ? [String(n - 1)] : []), '@', 'a'];
    return { text: [...list], target, fixes: [{ skill: 'q', at: (q) => (q.line === 0 ? keys : null) }] };
  },
  // A word starts with the wrong case: ~ on its first letter (stage 65).
  '~': (clean, random) => {
    const w = pick(words(clean), random);
    if (!w) return null;
    const line = clean[w.line]!;
    const c = line[w.start]!;
    const flipped = c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase();
    const text = replaceLine(clean, w.line, line.slice(0, w.start) + flipped + line.slice(w.start + 1));
    return { text, target: [...clean], fixes: [{ skill: '~', at: (q) => (q.line === w.line && q.ch === w.start ? ['~'] : null) }] };
  },
  // A line indented one step (2 spaces) too little or too much.
  '>>': (clean, random) => {
    const lines = clean.map((_, i) => i).filter((i) => clean[i]!.trim().length > 0 && indentOf(clean[i]!) >= 2 && indentOf(clean[i]!) % 2 === 0);
    const i = pick(lines, random);
    if (i === undefined) return null;
    const line = clean[i]!;
    const less = random() < 0.6;
    const text = replaceLine(clean, i, less ? line.slice(2) : `  ${line}`);
    return { text, target: [...clean], fixes: [{ skill: '>>', at: (q) => (q.line === i ? (less ? ['>', '>'] : ['<', '<']) : null) }] };
  },
  // The end of a line is wrong from a word on: C there and type the rest.
  C: (clean, random) => {
    const list = words(clean).filter((w) => {
      const rest = clean[w.line]!.slice(w.start);
      return rest.length >= 3 && rest.length <= 12 && w.start > indentOf(clean[w.line]!);
    });
    const w = pick(list, random);
    if (!w) return null;
    const line = clean[w.line]!;
    const rest = line.slice(w.start);
    const wrong = unlike(w.word, random);
    if (!wrong) return null;
    const text = replaceLine(clean, w.line, line.slice(0, w.start) + wrong + pick(['', ';', ' 0', '()'], random)!);
    return { text, target: [...clean], fixes: [{ skill: 'C', at: (q) => (q.line === w.line && q.ch === w.start ? ['C', ...typed(rest), '<Esc>'] : null) }] };
  },
  // A word in the wrong case all through: gUiw or guiw from anywhere in it.
  gU: (clean, random) => {
    const w = pick(words(clean).filter((x) => x.word === x.word.toUpperCase() || x.word === x.word.toLowerCase()), random);
    if (!w) return null;
    const line = clean[w.line]!;
    const upper = w.word === w.word.toUpperCase();
    const text = replaceLine(clean, w.line, line.slice(0, w.start) + (upper ? w.word.toLowerCase() : w.word.toUpperCase()) + line.slice(w.start + w.word.length));
    const end = w.start + w.word.length;
    return { text, target: [...clean], fixes: [{ skill: 'gU', at: (q) => (q.line === w.line && q.ch >= w.start && q.ch < end ? (upper ? ['g', 'U', 'i', 'w'] : ['g', 'u', 'i', 'w']) : null) }] };
  },
  // Wrong text in brackets: ci( (or ci[, ci{) from inside them or on one of them.
  'ci(': (clean, random) => {
    const found: { i: number; open: number; close: number; o: string }[] = [];
    clean.forEach((line, i) => {
      for (const m of line.matchAll(/\(([^()]{1,16})\)|\[([^[\]]{1,16})\]|\{([^{}]{1,16})\}/g)) found.push({ i, open: m.index!, close: m.index! + m[0].length - 1, o: m[0][0]! });
    });
    const f = pick(found.filter((x) => !/["']/.test(clean[x.i]!.slice(x.open, x.close))), random);
    if (!f) return null;
    const line = clean[f.i]!;
    const inside = line.slice(f.open + 1, f.close);
    const wrong = unlike(inside.replace(/\W/g, ''), random) ?? 'zap';
    const text = replaceLine(clean, f.i, line.slice(0, f.open + 1) + wrong + line.slice(f.close));
    const close = f.open + 1 + wrong.length;
    return { text, target: [...clean], fixes: [{ skill: 'ci(', at: (q) => (q.line === f.i && q.ch >= f.open && q.ch <= close ? ['c', 'i', f.o, ...typed(inside), '<Esc>'] : null) }] };
  },
  // A number is off by a few: Ctrl-a or Ctrl-x with a count.
  '<C-a>': (clean, random) => number(clean, random),
  // A column on several lines: type into it or delete it with Visual block.
  '<C-v>': (clean, random) => block(clean, random),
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
    // Only in a language with a line comment, and with its own mark (stage 101).
    const mark = commentMark(clean);
    if (!mark) return null;
    // A line that does something: commenting out a lone `}` would break the code.
    const lines = clean.map((_, i) => i).filter((i) => clean[i]!.trim().length > 0 && !/^[\]})]+[;,]?$/.test(clean[i]!.trim()));
    const i = pick(lines, random);
    if (i === undefined) return null;
    const line = clean[i]!;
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
  // Two letters in the wrong order (teh): x takes the first, p puts it back after the second (stage 120).
  xp: (clean, random) => {
    const w = pick(words(clean), random);
    if (!w) return null;
    const p = w.start + Math.floor(random() * (w.word.length - 1));
    const line = clean[w.line]!;
    const a = line[p]!;
    const b = line[p + 1]!;
    if (a.toLowerCase() === b.toLowerCase()) return null;
    const text = replaceLine(clean, w.line, line.slice(0, p) + b + a + line.slice(p + 2));
    return { text, target: [...clean], fixes: [{ skill: 'xp', at: (q) => (q.line === w.line && q.ch === p ? ['x', 'p'] : null) }] };
  },
  // Two lines in the wrong order: dd the first, p puts it under the second; or from the second, dd and P above (stage 120).
  ddp: (clean, random) => {
    const pairs = clean.flatMap((l, i) => (i + 1 < clean.length && l.trim().length > 0 && clean[i + 1]!.trim().length > 0 && l !== clean[i + 1] ? [i] : []));
    const i = pick(pairs, random);
    if (i === undefined) return null;
    const text = clean.map((l, j) => (j === i ? clean[i + 1]! : j === i + 1 ? clean[i]! : l));
    return {
      text,
      target: [...clean],
      fixes: [
        { skill: 'ddp', at: (q) => (q.line === i ? ['d', 'd', 'p'] : null) },
        // After dd on the last line the cursor is already on the line above: no k then.
        { skill: 'ddp', at: (q) => (q.line === i + 1 ? (i + 2 === clean.length ? ['d', 'd', 'P'] : ['d', 'd', 'k', 'P']) : null) },
      ],
    };
  },
  // A line written twice, as when the second is about to be changed: yy and p (or P) on it (stage 120).
  yyp: (clean, random) => {
    // A line that does something, not a lone bracket; and not one already next to a copy of itself.
    const lines = clean.map((_, i) => i).filter((i) => clean[i]!.trim().length >= 4 && !/^[\]})]+[;,]?$/.test(clean[i]!.trim()) && clean[i - 1] !== clean[i] && clean[i + 1] !== clean[i]);
    const i = pick(lines, random);
    if (i === undefined) return null;
    const target = [...clean.slice(0, i + 1), clean[i]!, ...clean.slice(i + 1)];
    return { text: [...clean], target, fixes: [{ skill: 'yyp', at: (q) => (q.line === i ? ['y', 'y', 'p'] : null) }] };
  },
  // A whole line is wrong: S (or cc) from anywhere on it, and type it again (stage 120).
  // Only lines without indent: Vim keeps it only with autoindent on, the game's editor always.
  S: (clean, random) => {
    const lines = clean.map((_, i) => i).filter((i) => indentOf(clean[i]!) === 0 && clean[i]!.length >= 6 && clean[i]!.length <= 22 && /\w/.test(clean[i]!));
    const i = pick(lines, random);
    if (i === undefined) return null;
    const junk = pick(JUNK_LINES.filter((j) => j !== clean[i] && !clean.includes(j)), random)!;
    const text = replaceLine(clean, i, junk);
    return { text, target: [...clean], fixes: [{ skill: 'S', at: (q) => (q.line === i ? ['S', ...typed(clean[i]!), '<Esc>'] : null) }] };
  },
  // A quoted note that should not be there, with the space after it: da" takes both, from anywhere in it (stage 120).
  'da"': (clean, random) => {
    // On a line without quotes of its own, before a word that follows a space (or starts the line).
    const spots = words(clean).filter((w) => !clean[w.line]!.includes('"') && (w.start === 0 || clean[w.line]![w.start - 1] === ' '));
    const w = pick(spots, random);
    if (!w) return null;
    // Two words inside: with one, dW from the first quote would take it all in fewer keys.
    const first = unlike(w.word, random) ?? 'zap';
    const second = pick(FILLER.filter((f) => f !== first && f.length <= 5), random)!;
    const line = clean[w.line]!;
    const quoted = `"${first} ${second}"`;
    const text = replaceLine(clean, w.line, line.slice(0, w.start) + quoted + ' ' + line.slice(w.start));
    const end = w.start + quoted.length;
    return { text, target: [...clean], fixes: [{ skill: 'da"', at: (q) => (q.line === w.line && q.ch >= w.start && q.ch < end ? ['d', 'a', '"'] : null) }] };
  },
  // A block of lines that should not be there, with its empty line: dap takes both, from any of its lines (stage 148).
  dap: (clean, random) => {
    const blank = (i: number) => clean[i] !== undefined && clean[i]!.trim() === '';
    // Where a block can go: at the top, after a single empty line between two blocks, or at the end.
    // dap takes the empty line after a block; at the end there is none, so it takes the one before.
    const places = clean.flatMap((_, i) => (i === 0 ? (blank(0) ? [] : [0]) : blank(i - 1) && !blank(i) && !blank(i - 2) ? [i] : []));
    if (!blank(clean.length - 1)) places.push(clean.length);
    const at = pick(places, random);
    if (at === undefined) return null;
    // Comments, so the lines fit any code text; texts without a comment mark (HTML, logs) get none.
    const mark = commentMark(clean);
    if (!mark) return null;
    const block = pick(JUNK_NOTES, random)!.map((l) => mark + l);
    const text = at === clean.length ? [...clean, '', ...block] : [...clean.slice(0, at), ...block, '', ...clean.slice(at)];
    const first = at === clean.length ? clean.length + 1 : at;
    return { text, target: [...clean], fixes: [{ skill: 'dap', at: (q) => (q.line >= first && q.line < first + block.length ? ['d', 'a', 'p'] : null) }] };
  },
};

/** Numbers as Ctrl-a sees them (codemirror-vim and Vim use the same rule): the first match that ends after the cursor. */
const NUMBER_RE = /(-?)(?:(0x)([\da-f]+)|(0b|0|)(\d+))/gi;

/** `n` as keys: nothing for 1, the digits otherwise. */
const countKeys = (n: number): Key[] => (n > 1 ? [...String(n)] : []);

function moveDown(lines: number): Key[] {
  return lines > 1 ? [...String(lines), 'j'] : ['j'];
}

function number(clean: readonly string[], random: () => number): Task | null {
  // Plain decimal numbers: no minus, no leading zero, not glued to a letter (`h1`).
  const found: { i: number; from: number; to: number; value: number }[] = [];
  clean.forEach((line, i) => {
    for (const m of line.matchAll(NUMBER_RE)) {
      if (m[1] || m[2] || m[4] || !/^[1-9]\d{0,3}$/.test(m[5] ?? '')) continue;
      if (/[A-Za-z_.]/.test(line[m.index! - 1] ?? '')) continue;
      found.push({ i, from: m.index!, to: m.index! + m[0].length, value: Number(m[5]) });
    }
  });
  const f = pick(found, random);
  if (!f) return null;
  const delta = 1 + Math.floor(random() * (random() < 0.5 ? 2 : 9));
  // The spoiled number is lower (Ctrl-a fixes it) or higher (Ctrl-x fixes it).
  const up = f.value - delta >= 1 && random() < 0.5;
  const wrong = up ? f.value - delta : f.value + delta;
  const line = clean[f.i]!;
  const spoiled = line.slice(0, f.from) + wrong + line.slice(f.to);
  const text = replaceLine(clean, f.i, spoiled);
  // Where Ctrl-a picks this number: after the end of the number before it, up to its own last digit.
  const matches = [...spoiled.matchAll(NUMBER_RE)].map((m) => ({ from: m.index!, to: m.index! + m[0].length }));
  const k = matches.findIndex((m) => m.from === f.from);
  if (k < 0 || matches[k]!.to !== f.from + String(wrong).length) return null;
  const lo = k > 0 ? matches[k - 1]!.to : 0;
  const hi = matches[k]!.to;
  const keys: Key[] = [...countKeys(delta), up ? '<C-a>' : '<C-x>'];
  return { text, target: [...clean], fixes: [{ skill: '<C-a>', at: (q) => (q.line === f.i && q.ch >= lo && q.ch < hi ? keys : null) }] };
}

function block(clean: readonly string[], random: () => number): Task | null {
  // Three to five lines in a row with the same indent: a column to type into (or delete from).
  const runs: { i: number; n: number; indent: number }[] = [];
  for (let i = 0; i < clean.length; i++) {
    const indent = indentOf(clean[i]!);
    for (let n = 3; n <= 5 && i + n <= clean.length; n++) {
      const rows = clean.slice(i, i + n);
      if (rows.every((r) => r.trim().length > 0 && indentOf(r) === indent)) runs.push({ i, n, indent });
      else break;
    }
  }
  const r = pick(runs, random);
  if (!r) return null;
  const mark = pick(['// ', '# ', '> '], random)!;
  const marked = clean.map((l, j) => (j >= r.i && j < r.i + r.n ? l.slice(0, r.indent) + mark + l.slice(r.indent) : l));
  const last = r.i + r.n - 1;
  const down = moveDown(r.n - 1);
  const up: Key[] = [...down.slice(0, -1), 'k'];
  const vertical = (q: Pos) => (q.line === r.i ? down : q.line === last ? up : null);
  if (random() < 0.5) {
    // Comment the lines out: a one-column block, then I.
    return {
      text: [...clean],
      target: marked,
      fixes: [{ skill: '<C-v>', at: (q) => (q.ch === r.indent && vertical(q) ? ['<C-v>', ...vertical(q)!, 'I', ...typed(mark), '<Esc>'] : null) }],
    };
  }
  // Take the marks out: a block as wide as the mark, then d.
  const w = mark.length - 1;
  const across = (q: Pos): Key[] | null => (q.ch === r.indent ? Array(w).fill('l') : q.ch === r.indent + w ? Array(w).fill('h') : null);
  return {
    text: marked,
    target: [...clean],
    fixes: [{ skill: '<C-v>', at: (q) => (vertical(q) && across(q) ? ['<C-v>', ...vertical(q)!, ...across(q)!, 'd'] : null) }],
  };
}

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

/**
 * The comment mark of a text's language, or null for prose and for languages without a line comment (stage 101):
 * a `#` in JavaScript or a `//` in Python would not be what anyone types.
 */
export function commentMark(text: readonly string[]): CommentMark | null {
  return COMMENT_MARKS.get(text[0] ?? '') ?? ownMarks.get(text) ?? null;
}

export type CommentMark = '// ' | '# ' | '-- ';
/** The player's own texts (stage 104), by the text itself: the mark their comments use. */
let ownMarks = new WeakMap<readonly string[], CommentMark>();
/** The comment mark of the player's own texts, so I rounds can comment out a line the way they would. */
export function setOwnMark(texts: readonly (readonly string[])[], mark: CommentMark | null) {
  ownMarks = new WeakMap();
  if (mark) for (const t of texts) ownMarks.set(t, mark);
}

/** Texts by their first line: which line comment their language has. Prose, HTML, CSS, JSON and logs have none. */
const COMMENT_MARKS = new Map<string, CommentMark>([
  ...["name = \"vim\"", "for item in items:", "git add .", "def greet(name):", "import os", "while queue:", "matrix = [", "server:", "FROM node:22-slim", "cd ~/projects/site", "grep -rn \"TODO\" src/", "class Stack:", "def area(w, h):", "git checkout -b fix-login", "x = 10"].map((l) => [l, '# '] as const),
  ...["function add(a, b) {", "if (ready) {", "const user = {", "let total = 0;", "const items = await fetch(url);", "export function clamp(x, lo, hi) {", "fn main() {", "func add(a int, b int) int {", "#include <stdio.h>", "for (int i = 0; i < n; i++) {", "type User = {", "if err != nil {", "const [count, setCount] = useState(0);", "let names = [\"ana\", \"bo\", \"cy\"];"].map((l) => [l, '// '] as const),
  ...["SELECT name, age", "UPDATE users"].map((l) => [l, '-- '] as const),
]);

function missingLine(clean: readonly string[], random: () => number): Task | null {
  // A short line of the text went missing: type it back (stage 101; it used to add a line like `break;` to a poem).
  // It and its neighbors are unindented and do not open a block, so the editor adds no indent.
  const plain = (s: string | undefined) => s !== undefined && s.trim().length > 0 && indentOf(s) === 0 && !/[{:([]$/.test(s);
  const spots = clean.map((_, i) => i).filter((i) => i > 0 && plain(clean[i - 1]) && plain(clean[i]) && clean[i]!.length <= 20 && plain(clean[i + 1]));
  const i = pick(spots, random);
  if (i === undefined) return null;
  const add = clean[i]!;
  const text = [...clean.slice(0, i), ...clean.slice(i + 1)];
  return {
    text,
    target: [...clean],
    fixes: [
      { skill: 'o', at: (q) => (q.line === i - 1 ? ['o', ...typed(add), '<Esc>'] : null) },
      { skill: 'O', at: (q) => (q.line === i ? ['O', ...typed(add), '<Esc>'] : null) },
    ],
  };
}

/**
 * The largest count a round may ask for (stage 101): what someone who knows Vim would really type.
 * Words and letters are counted at a glance up to 3 (`3w`, `2fa`); a `5E` or `4ge` is the fewest keys
 * but nobody counts five words. Lines up to 9: a short text has no more, and a long one shows numbers.
 * `G` and `gg` take a line number. Other moves (`$`, `*`, `0` ...) take none.
 */
export const MAX_COUNT = 3;
const LINE_MAX = 9;
const WITHIN = new Set(['w', 'b', 'e', 'W', 'B', 'E', 'ge', 'gE', 'h', 'l', 'f', 'F', 't', 'T', ';', ',', '{', '}']);
const LINES = new Set(['j', 'k', '+', '-', '_']);
const NUMBERED = new Set(['G', 'gg']);

/** True when a path's moves need a count nobody would type, like `21l`, `5E` or `3$` (edits such as `6<C-a>` are not judged). */
export const hasBigCount = (keys: readonly Key[]): boolean =>
  splitCommands(keys).some((c) => {
    if (!c.parts.includes('count')) return false;
    const move = c.parts.at(-1)!;
    const n = parseInt(keys.slice(c.from, c.to).join(''), 10);
    if (NUMBERED.has(move)) return false;
    if (LINES.has(move)) return n > LINE_MAX;
    if (WITHIN.has(move)) return n > MAX_COUNT;
    // A count on another move (`3$`, `2*`), or on an edit: moves are judged, edits are not.
    return MOVES_WITHOUT_COUNT.has(move);
  });
const MOVES_WITHOUT_COUNT = new Set(['$', '^', '0', '*', '#', 'n', 'N', '%', '<C-d>', '<C-u>', 'H', 'M', 'L', '|']);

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
  /** The edit part of `best` (after the motion). */
  edit: Key[];
  /** A second edit in the same round (stage 116): the round practices both. */
  also?: EditSkill;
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
  const allowed = routeAllowed(openEdits, motions);
  // Few texts suit some moves (ci" needs quotes), and looking is cheap: only the searches are counted closely.
  // With 12 looks in all, a pinned ci" round turned into another move one time in five.
  let searches = 0;
  for (let looks = 0; looks < 400 && searches < 30; looks++) {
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
    searches++;
    const sol = solveToFinish(task.text, start, (p) => keysAt(p)?.length ?? null, allowed, { maxStates: 60_000 });
    if (!sol || (sol.keys.length === 0 && !SEVERAL.has(focus)) || hasBigCount(sol.keys)) continue;
    const edit = keysAt(sol.at)!;
    return { text: task.text, target: task.target, start, at: sol.at, best: [...sol.keys, ...edit], skill: focus, edit };
  }
  return null;
}

/** Searches that come with an edit such as cgn. */
const EDIT_SEARCHES: ReadonlySet<string> = new Set(['/', 'n', '*']);

/**
 * What the suggested way to the edit may use: a search that only an edit brought along is part of that edit,
 * not an open move. Trying them all on the way made a round take a second instead of 25 ms.
 */
export function routeAllowed(openEdits: readonly EditSkill[], motions: readonly string[]): string[] {
  return editAllowed(openEdits, motions).filter((c) => !EDIT_SEARCHES.has(c) || motions.includes(c));
}

/**
 * Edits that change one line and leave the cursor on it: two of them can go in one round (stage 116), and
 * after the first the cursor's line is known. Not o O dd J (they add or take lines), not the ones that bring
 * their own texts, not a block or a macro.
 */
export const ONE_LINE_EDITS: ReadonlySet<EditSkill> = new Set(['x', 'r', 'A', 'dw', 'cw', 'D', 'I', 'ciw', 'daw', 'ci"', '<C-a>', '~', '>>', 'C', 'gU', 'ci(', 'xp', 'S', 'da"']);
/** Each search of a two-place round stops here: they come after a round ends, and must not keep the player waiting. */
const TWO_PLACE_STATES = 15_000;
/** Moves that land the same wherever on the line the cursor is: after an edit, the walk on can start with one. */
const ANY_COLUMN = new Set(['+', '-', '_', 'G', 'gg', '{', '}', '^', '0']);

const changedLines = (a: readonly string[], b: readonly string[]) => a.flatMap((l, i) => (l !== b[i] ? [i] : []));

/**
 * A round with two things to fix in different places (stage 116), for a player who has mastered the edits:
 * closer to real editing than one fix after a walk. Both fixes are one-line edits on different lines; the
 * suggestion fixes the one nearer by its search first. After it, the cursor's column is not known without an
 * editor, so the walk on starts with a move that does not need it (`+`, `G`, `^` ...), or with `0`. The
 * suggestion is then not always the fewest keys: these rounds say "suggested", as edit rounds do.
 */
export function makeTwoPlaceRound(
  texts: readonly (readonly string[])[],
  focus: EditSkill,
  openEdits: readonly EditSkill[],
  motions: readonly string[],
  random: () => number,
): EditRound | null {
  if (!ONE_LINE_EDITS.has(focus) || !motions.includes('0')) return null;
  const others = openEdits.filter((e) => ONE_LINE_EDITS.has(e) && e !== focus);
  if (others.length === 0) return null;
  const allowed = routeAllowed(openEdits, motions);
  let searches = 0;
  for (let looks = 0; looks < 200 && searches < 6; looks++) {
    const clean = texts[Math.floor(random() * texts.length)]!;
    const second = others[Math.floor(random() * others.length)]!;
    // The focus mistake on the clean text, then another mistake on top of it, on another line.
    const one = MAKERS[focus](clean, random);
    if (!one || one.text.length !== clean.length) continue;
    const two = MAKERS[second](one.text, random);
    if (!two || two.text.length !== clean.length) continue;
    const l1 = changedLines(one.text, clean);
    const l2 = changedLines(two.text, one.text);
    if (l1.length !== 1 || l2.length !== 1 || l1[0] === l2[0]) continue;
    const f1 = one.fixes.filter((f) => f.skill === focus);
    const f2 = two.fixes.filter((f) => f.skill === second);
    if (f1.length === 0 || f2.length === 0) continue;
    const keysAt = (fixes: Fix[]) => (p: Pos): Key[] | null => {
      let best: Key[] | null = null;
      for (const f of fixes) {
        const k = f.at(p);
        if (k && (!best || k.length < best.length)) best = k;
      }
      return best;
    };
    const at1 = keysAt(f1);
    const at2 = keysAt(f2);
    const spots: Pos[] = [];
    two.text.forEach((l, line) => {
      for (let ch = 0; ch < Math.max(1, l.length); ch++) if (l[ch] !== ' ') spots.push({ line, ch });
    });
    const start = spots[Math.floor(random() * spots.length)]!;
    searches++;
    // The second mistake is fixed first (its fixes work on the text with both mistakes); then the focus one.
    const a = solveToFinish(two.text, start, (p) => at2(p)?.length ?? null, allowed, { maxStates: TWO_PLACE_STATES });
    if (!a || hasBigCount(a.keys)) continue;
    const from = { line: a.at.line, ch: 0 };
    const b = solveToFinish(one.text, from, (p) => at1(p)?.length ?? null, allowed, { maxStates: TWO_PLACE_STATES });
    if (!b || hasBigCount(b.keys)) continue;
    const head = b.keys.find((k) => !/^[1-9]$/.test(k));
    const free = head !== undefined && (ANY_COLUMN.has(head) || (head === 'g' && b.keys[b.keys.indexOf(head) + 1] === 'g'));
    const bridge: Key[] = free ? [] : ['0'];
    const edit1 = at1(b.at)!;
    const edit2 = at2(a.at)!;
    return { text: two.text, target: [...clean], start, at: a.at, best: [...a.keys, ...edit2, ...bridge, ...b.keys, ...edit1], skill: focus, edit: edit1, also: second };
  }
  return null;
}

/** Commands an edit round allows: the open motions, the open edits, `i` and `a` to type anywhere, and `u` to take a mistake back. */
export function editAllowed(openEdits: readonly EditSkill[], motions: readonly string[]): string[] {
  return [...new Set([...motions, ...openEdits.flatMap((s) => EDIT_ALLOWED[s]), 'i', 'a', 'u'])];
}
