/**
 * Practice on the player's own text (stage 104): pasted code or prose made into short texts that endless
 * rounds are made from. Pure and stored nowhere: the text stays in the page it was pasted into.
 */

/** Most characters read from a paste: about 400 lines of code. */
export const MAX_CHARS = 20_000;
/** Longer lines are wrapped at a space, like `gq` would: a round must fit the window. */
export const MAX_LINE = 60;
/** A text a round is made on: a few lines, like the built-in ones. */
export const CHUNK_LINES: readonly [number, number] = [4, 8];
/** Fewer usable lines than this and there is nothing to practice on. */
export const MIN_LINES = 4;

export type OwnTextProblem = 'empty' | 'tooShort' | 'notEnglish' | 'longLines' | 'noWords';

export interface OwnChanges {
  /** Tabs were made 4 spaces. */
  tabs: boolean;
  /** Long prose lines that were wrapped. */
  wrapped: number;
  /** Lines left out: letters other than English (Chinese, accents, emoji), or long lines of code. */
  foreign: number;
  long: number;
  /** Only the first MAX_CHARS characters were read. */
  cut: boolean;
}

export interface OwnText {
  /** Short texts rounds are made on. */
  chunks: string[][];
  /** What was changed on the way in, so the page can say so. */
  changed: OwnChanges;
  /** The mark of the comments the text already has, for rounds that comment out a line; null without any. */
  mark: '// ' | '# ' | '-- ' | null;
}

/** The line comment the text uses most, from lines that are only a comment; none in prose. `#include` and `#!` are not comments. */
export function markOf(lines: readonly (string | null)[]): OwnText['mark'] {
  const n = { '// ': 0, '# ': 0, '-- ': 0 };
  for (const l of lines) {
    const t = l?.trimStart() ?? '';
    if (t.startsWith('//')) n['// ']++;
    else if (/^#(?![!a-z])/.test(t)) n['# ']++;
    else if (t.startsWith('--') && !t.startsWith('---')) n['-- ']++;
  }
  // Prose has no comments: a `# ` there is a Markdown heading.
  if (!lines.some((l) => l !== null && looksLikeCode(l))) return null;
  const best = (Object.entries(n) as [keyof typeof n, number][]).sort((a, b) => b[1] - a[1])[0]!;
  return best[1] > 0 ? best[0] : null;
}

/** Printable ASCII: what the editor, the solver and real Vim agree on. */
const PLAIN = /^[\x20-\x7e]*$/;

/** Wraps one line at spaces, keeping its indent on the following parts. A word longer than the limit is cut. */
export function wrapLine(line: string, max = MAX_LINE): string[] {
  if (line.length <= max) return [line];
  const indent = /^ */.exec(line)![0].slice(0, max / 2);
  const out: string[] = [];
  let rest = line;
  while (rest.length > max) {
    let at = rest.lastIndexOf(' ', max);
    if (at <= indent.length) at = max;
    out.push(rest.slice(0, at).trimEnd());
    rest = indent + rest.slice(at).trimStart();
  }
  if (rest.trim()) out.push(rest);
  return out;
}

/** What web pages and word processors make of plain signs, and spaces that only look like one. */
const TYPED: readonly (readonly [RegExp, string])[] = [
  [/[\v\f\u0085\u2028\u2029]/g, '\n'],
  [/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' '],
  [/[\u00ad\u200b-\u200d\u2060\ufeff]/g, ''],
  [/[\u2018\u2019\u201a\u2032]/g, "'"],
  [/[\u201c\u201d\u201e\u2033]/g, '"'],
  [/[\u2010-\u2015\u2022\u2212]/g, '-'],
  [/\u2026/g, '...'],
];
const asTyped = (text: string) => TYPED.reduce((t, [sign, plain]) => t.replace(sign, plain), text);

/** Mostly words, whatever signs stand between them: `the feelings (if any) are known; he said so.` */
function isSentence(line: string): boolean {
  const all = line.trim().split(/\s+/);
  const words = all.filter((w) => /^["'(]*[A-Za-z]+(['-][A-Za-z]+)*(\([a-z]+\))?[)"'.,;:!?]*$/.test(w));
  return words.length >= 4 && words.length >= all.length * 0.8;
}

/** Code rather than prose: wrapping it would make lines nobody writes. */
const looksLikeCode = (line: string) => /[;{}=<>[\]]|\w\(|^ {2}/.test(line);

/**
 * A line with letters the editor does not move over like Vim (Chinese, accents, emoji). A comment in them is
 * taken off: '' when the line was only that comment, the code before it otherwise. Null when the letters are
 * in the code itself.
 */
export function plainPart(line: string): string | null {
  if (PLAIN.test(line)) return line;
  const before = line.slice(0, line.search(/[^\x20-\x7e]/));
  const mark = /(\/\/|#|--)[^'"`]*$/.exec(before);
  return mark ? before.slice(0, mark.index).trimEnd() : null;
}

/** A place where a text must end: a line was left out there, so the lines around it do not belong together. */
export const BREAK = null;

/**
 * The text cleaned up as lines: tabs as 4 spaces, no trailing spaces, no runs of blank lines, nothing but
 * plain characters. Long prose lines are wrapped; where a long line of code or a line that is not plain was
 * left out, the text breaks (BREAK), so code is never cut in two or joined wrongly.
 */
export function cleanLines(raw: string): { lines: (string | null)[]; changed: OwnChanges } {
  const cut = raw.length > MAX_CHARS;
  const text = asTyped(cut ? raw.slice(0, MAX_CHARS) : raw);
  const changed: OwnChanges = { tabs: text.includes('\t'), wrapped: 0, foreign: 0, long: 0, cut };
  const lines: (string | null)[] = [];
  const all = text.split(/\r\n|\r|\n/);
  // A cut paste ends in the middle of a line: that line is left out.
  if (cut) all.pop();
  for (const l of all) {
    const tidy = l.replace(/\t/g, '    ').replace(/\s+$/, '');
    const line = plainPart(tidy);
    const long = line !== null && line.length > MAX_LINE && looksLikeCode(line) && (line.startsWith('  ') || !isSentence(line));
    if (line === null || long) {
      if (long) changed.long++;
      else changed.foreign++;
      if (lines.length > 0 && lines.at(-1) !== BREAK) lines.push(BREAK);
      continue;
    }
    // Only a comment in other letters: left out, the code around it stays together.
    if (line === '' && tidy !== '') {
      changed.foreign++;
      continue;
    }
    if (line === '' && (lines.length === 0 || lines.at(-1) === '' || lines.at(-1) === BREAK)) continue;
    const parts = wrapLine(line);
    if (parts.length > 1) changed.wrapped++;
    lines.push(...parts);
  }
  while (lines.length > 0 && (lines.at(-1) === '' || lines.at(-1) === BREAK)) lines.pop();
  return { lines, changed };
}

/** Enough to move around in: three lines with words, 30 letters or more. */
const worthPractice = (chunk: readonly string[]) =>
  chunk.filter((l) => /[A-Za-z0-9]{2}/.test(l)).length >= 3 && chunk.join('').replace(/\s/g, '').length >= 30;

/**
 * Splits lines into texts of up to 8 lines: always at a BREAK, at a blank line once a text has 4 lines.
 * The indent all lines of a text share is taken off.
 * A text without a few words on three lines is left out: no round can be made on it.
 */
export function chunksOf(lines: readonly (string | null)[]): string[][] {
  const [lo, hi] = CHUNK_LINES;
  const out: string[][] = [];
  let chunk: string[] = [];
  const close = () => {
    while (chunk.at(-1) === '') chunk.pop();
    // A piece from inside a function starts at the left edge, as the game's texts do.
    const indent = Math.min(...chunk.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length));
    if (indent > 0 && indent < Infinity) chunk = chunk.map((l) => l.slice(indent));
    if (worthPractice(chunk)) out.push(chunk);
    chunk = [];
  };
  for (const l of lines) {
    if (l === BREAK || (l === '' && chunk.length >= lo)) close();
    else if (l !== '' || chunk.length > 0) chunk.push(l);
    if (chunk.length >= hi) close();
  }
  close();
  return out;
}

/** The player's text made ready, or why it cannot be used. */
export function prepareOwnText(raw: string): OwnText | { problem: OwnTextProblem } {
  if (!raw.trim()) return { problem: 'empty' };
  const { lines, changed } = cleanLines(raw);
  const kept = lines.filter((l) => l?.trim()).length;
  if (kept < MIN_LINES) {
    // Mostly lines left out: say which kind, so the player knows what to paste instead.
    if (changed.foreign > kept && changed.foreign >= changed.long) return { problem: 'notEnglish' };
    if (changed.long > kept) return { problem: 'longLines' };
    return { problem: 'tooShort' };
  }
  const chunks = chunksOf(lines);
  return chunks.length === 0 ? { problem: 'noWords' } : { chunks, changed, mark: markOf(lines) };
}
