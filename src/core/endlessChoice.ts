import type { Key, Pos } from './types';
import type { EditSkill } from './endlessData';
import { EDIT_ALLOWED, ONE_LINE_EDITS, hasBigCount, routeAllowed, spoil, typed, type Fix } from './endlessEdit';
import { solveShortest } from './solver';

/**
 * Choice rounds (stage 141): a small fix with no command named, for a player who knows the edits. Being quick
 * at a named edit does not show that the player picks it in a real edit; here they have to. Every reasonable
 * way to make the line right is tried with the open commands, and the answer afterwards says which one took
 * fewest keys here and why.
 */

/** A way to fix it: the command that does the fix, and the keys from the start, walk included. */
export interface Way {
  skill: EditSkill | 'i';
  keys: Key[];
}

export interface ChoiceRound {
  text: string[];
  target: string[];
  start: Pos;
  /** Where the fewest-keys way makes its fix. */
  at: Pos;
  /** The fewest keys found (a walk with the open moves to each place, then the fix). */
  best: Key[];
  skill: EditSkill | 'i';
  /** Every way that works, fewest keys first, one per command. */
  ways: Way[];
}

/** Edits whose spoiled texts make good choice rounds: one line, and more than one sensible fix. */
const FROM: readonly EditSkill[] = ['x', 'r', 'A', 'dw', 'cw', 'D', 'I', 'ciw', 'daw', 'C', '~', 'S'];
/** The other ways must be sensible: not far longer than the fewest. */
const NEAR = 6;
/** Searches stop here: one round has several, and they come between rounds. */
const STATES = 15_000;

const isWord = (c: string | undefined) => c !== undefined && /\w/.test(c);
const indentOf = (s: string) => s.length - s.trimStart().length;
const swapCase = (c: string) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());

/**
 * Ways to turn one line into another, each with the places it works from. Only plain cases that act the same in
 * the game's editor and in Vim (checked with `scripts/compare-vim.ts endless N choice`).
 */
export function waysToFix(line: number, from: string, to: string): Fix[] {
  if (from === to) return [];
  let p = 0;
  while (p < from.length && p < to.length && from[p] === to[p]) p++;
  let s = 0;
  while (s < from.length - p && s < to.length - p && from[from.length - 1 - s] === to[to.length - 1 - s]) s++;
  const cut = from.slice(p, from.length - s);
  const put = to.slice(p, to.length - s);
  const fixes: Fix[] = [];
  const add = (skill: Fix['skill'], at: (q: Pos) => Key[] | null) => fixes.push({ skill, at: (q) => (q.line === line ? at(q) : null) });
  const onLine = (keys: Key[]) => () => keys;
  if (cut === '' && p === from.length) add('A', onLine(['A', ...typed(put), '<Esc>']));
  if (cut === '' && p === indentOf(from) && from.trim() !== '') add('I', onLine(['I', ...typed(put), '<Esc>']));
  if (cut === '' && p < from.length) add('i' as EditSkill, (q) => (q.ch === p ? ['i', ...typed(put), '<Esc>'] : null));
  if (cut === '' && p > 0) add('i' as EditSkill, (q) => (q.ch === p - 1 ? ['a', ...typed(put), '<Esc>'] : null));
  if (put === '' && cut.length >= 1 && cut.length <= 3) add('x', (q) => (q.ch === p ? Array(cut.length).fill('x') : null));
  if (put === '' && s === 0 && p > 0) add('D', (q) => (q.ch === p ? ['D'] : null));
  if (s === 0 && cut.length > 0 && put.length > 0 && p > indentOf(from)) add('C', (q) => (q.ch === p ? ['C', ...typed(put), '<Esc>'] : null));
  if (cut.length === 1 && put.length === 1 && put !== ' ') {
    add('r', (q) => (q.ch === p ? ['r', put] : null));
    if (/[A-Za-z]/.test(cut) && put === swapCase(cut)) add('~', (q) => (q.ch === p ? ['~'] : null));
  }
  // The whole word around the change: ciw from anywhere in it, cw from its start.
  let a = p;
  while (a > 0 && isWord(from[a - 1]) && isWord(from[a])) a--;
  if (cut === '' && a > 0 && isWord(from[a - 1])) while (a > 0 && isWord(from[a - 1])) a--;
  let b = from.length - s;
  while (b < from.length && isWord(from[b - 1]) && isWord(from[b])) b++;
  const word = from.slice(a, b);
  const into = to.slice(a, to.length - (from.length - b));
  if (word.length > 0 && /^\w+$/.test(word) && into.length > 0 && /^\w+$/.test(into)) {
    add('ciw', (q) => (q.ch >= a && q.ch < b ? ['c', 'i', 'w', ...typed(into), '<Esc>'] : null));
    add('cw', (q) => (q.ch === a ? ['c', 'w', ...typed(into), '<Esc>'] : null));
  }
  // A whole word taken out with the spaces after it (dw from its start, daw from anywhere in it), or with the
  // spaces before it at the end of a line (daw only). The change can sit one place off (`a b b` loses `b `).
  if (put === '') {
    for (let shift = 0; shift <= cut.length && p - shift >= 0; shift++) {
      const x = p - shift;
      const y = from.length - s - shift;
      if (shift > 0 && from.slice(x, y) !== cut.slice(cut.length - shift) + cut.slice(0, cut.length - shift)) break;
      const gone = from.slice(x, y);
      const m = /^(\w+)( +)$/.exec(gone);
      if (m && !isWord(from[x - 1]) && from[y] !== ' ' && y < from.length) {
        const end = x + m[1]!.length;
        add('dw', (q) => (q.ch === x ? ['d', 'w'] : null));
        add('daw', (q) => (q.ch >= x && q.ch < end ? ['d', 'a', 'w'] : null));
        break;
      }
      const n = /^( +)(\w+)$/.exec(gone);
      if (n && y === from.length && from[x - 1] !== ' ') {
        const w0 = x + n[1]!.length;
        add('daw', (q) => (q.ch >= w0 && q.ch < y ? ['d', 'a', 'w'] : null));
        break;
      }
    }
  }
  // Type the whole line again: Vim's S keeps no indent without autoindent, so only lines without one.
  if (indentOf(from) === 0 && indentOf(to) === 0 && to.length > 0) add('S', onLine(['S', ...typed(to), '<Esc>']));
  return fixes;
}

/** Whether a way's command may be used: its names are all in the allowed list. `i` and `a` always are. */
const usable = (skill: Fix['skill'], allowed: readonly string[]) => (skill as string) === 'i' || EDIT_ALLOWED[skill].every((c) => allowed.includes(c));

/**
 * A choice round on one of `texts`, or null when none comes out with two sensible ways. The spoiled text comes
 * from the maker of one open one-line edit; the ways are those of `waysToFix` and the maker's own.
 */
export function makeChoiceRound(
  texts: readonly (readonly string[])[],
  openEdits: readonly EditSkill[],
  motions: readonly string[],
  random: () => number,
): ChoiceRound | null {
  const from = FROM.filter((e) => openEdits.includes(e) && ONE_LINE_EDITS.has(e));
  if (from.length === 0) return null;
  const allowed = routeAllowed(openEdits, motions);
  for (let looks = 0; looks < 40; looks++) {
    const clean = texts[Math.floor(random() * texts.length)]!;
    const task = spoil(from[Math.floor(random() * from.length)]!, clean, random);
    if (!task || task.text.length !== task.target.length) continue;
    const changed = task.text.flatMap((l, i) => (l !== task.target[i] ? [i] : []));
    if (changed.length !== 1) continue;
    const line = changed[0]!;
    const fixes = [...task.fixes, ...waysToFix(line, task.text[line]!, task.target[line]!)].filter((f) => usable(f.skill, allowed));
    const skills = [...new Set(fixes.map((f) => f.skill))];
    if (skills.length < 2) continue;
    const spots: Pos[] = [];
    task.text.forEach((l, i) => {
      for (let ch = 0; ch < Math.max(1, l.length); ch++) if (l[ch] !== ' ') spots.push({ line: i, ch });
    });
    // Start off the changed line, so the walk is part of the choice.
    const away = spots.filter((q) => q.line !== line);
    const start = (away.length > 0 ? away : spots)[Math.floor(random() * (away.length > 0 ? away.length : spots.length))]!;
    // One search from the start for every way at once: places come in order of keys, so a way's first place is its best.
    const found = new Map<Fix['skill'], { keys: Key[]; at: Pos; total: number }>();
    let fewest = Infinity;
    solveShortest(task.text, start, [], allowed, {
      maxStates: STATES,
      visit: (q, cost, path) => {
        if (cost > fewest + NEAR || (found.size === skills.length && cost >= Math.max(...[...found.values()].map((f) => f.total)))) return 'stop';
        for (const f of fixes) {
          const k = f.at(q);
          if (!k) continue;
          const was = found.get(f.skill);
          if (was && was.total <= cost + k.length) continue;
          const walk = path();
          if (hasBigCount(walk)) continue;
          found.set(f.skill, { keys: [...walk, ...k], at: { line: q.line, ch: q.ch }, total: cost + k.length });
          fewest = Math.min(fewest, cost + k.length);
        }
        return 'go';
      },
    });
    const ways = [...found.entries()].filter(([, w]) => w.total <= fewest + NEAR).map(([skill, w]) => ({ skill, keys: w.keys, at: w.at }));
    ways.sort((x, y) => x.keys.length - y.keys.length);
    if (ways.length < 2 || ways[1]!.keys.length > ways[0]!.keys.length + NEAR) continue;
    const best = ways[0]!;
    return { text: task.text, target: task.target, start, at: best.at, best: best.keys, skill: best.skill, ways: ways.map(({ skill, keys }) => ({ skill, keys })) };
  }
  return null;
}
