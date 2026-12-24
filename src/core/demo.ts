import { splitCommands } from './commands';
import { lineChanges, pairLines, type Range } from './diff';
import { HALF_SCREEN, SCREEN_ROWS, type Frame } from './motions';
import type { Key, Pos } from './types';

/** A frame of a demonstration, with what is selected (Visual mode, or the match `:s` asks about) as places in the text. */
export interface DemoFrame extends Frame {
  selected: readonly Range[];
}

/**
 * What a stretch of text is at a moment: about to go, about to become something else, selected, just put in, a
 * search match, or passed over.
 */
export type DemoMark = 'gone' | 'changing' | 'selected' | 'fresh' | 'found' | 'passed';

export interface DemoStep {
  frame: DemoFrame;
  /** The group being pressed, and how many keys of it are down. -1 before the first key. */
  group: number;
  /** Per line, what each stretch is. Earlier entries win where they overlap. */
  marks: readonly (readonly (Range & { mark: DemoMark })[])[];
  /** The first line in view, for a text longer than the window. */
  top: number;
  /** How long to look at this step, in ms. */
  ms: number;
}

const START_MS = 1200;
const KEY_MS = 170;
const TYPE_MS = 100;
/** The text a command acts on lights up for this long before it changes. */
const ABOUT_MS = 700;
/** Time to read what a command did, and after typing, which needs no reading. */
const READ_MS = 1300;
const TYPED_MS = 450;

const offsets = (text: readonly string[]) => {
  let at = 0;
  return text.map((line) => (at += line.length + 1) - line.length - 1);
};

/** Places in the whole text, as stretches per line. */
function perLine(text: readonly string[], from: number, to: number): Range[] {
  const start = offsets(text);
  return text.map((line, i) => ({ from: Math.min(line.length, Math.max(0, from - start[i]!)), to: Math.min(line.length, Math.max(0, to - start[i]!)) }));
}

interface Part extends Range {
  /** The other text has something in this place too. */
  replaced: boolean;
}

/**
 * The parts of `text` that `other` does not have. Of three equal letters any one can be the one that went: then it is
 * the one a cursor (`near`) stands on, because that is what the command says.
 */
function parts(text: readonly string[], other: readonly string[], near: readonly Pos[]): Part[][] {
  const out: Part[][] = text.map((line) => [{ from: 0, to: line.length, replaced: false }]);
  pairLines(text, other).forEach((i, j) => {
    if (i === null) return;
    const line = text[i]!;
    const both = lineChanges(line, other[j]!);
    out[i] = both.current.map((r, n) => ({ ...r, replaced: both.target[n]!.to > both.target[n]!.from }));
    const [only] = out[i]!;
    if (out[i]!.length !== 1 || !only || only.replaced) return;
    const size = only.to - only.from;
    const at = near.filter((p) => p.line === i).map((p) => p.ch).find((ch) => line.slice(0, ch) + line.slice(ch + size) === other[j]);
    if (at !== undefined) out[i] = [{ from: at, to: at + size, replaced: false }];
  });
  return out;
}

const wordAt = (line: string, ch: number): string => [...line.matchAll(/\w+/g)].find((m) => ch < m.index + m[0].length)?.[0] ?? '';

/** Turn recorded frames (one before the first key, then one per key) into steps to show one after another. */
export function demoSteps(groups: readonly (readonly Key[])[], frames: readonly DemoFrame[]): DemoStep[] {
  const steps: DemoStep[] = [];
  let find = '';
  let top = 0;
  const push = (frame: DemoFrame, group: number, ms: number, about: Part[][], fresh: Range[][], passed: Range[]) => {
    const marks = frame.text.map((line, i) => {
      const out: (Range & { mark: DemoMark })[] = [];
      const add = (r: Range | undefined, mark: DemoMark) => r && r.to > r.from && out.push({ from: r.from, to: r.to, mark });
      for (const r of about[i] ?? []) add(r, r.replaced ? 'changing' : 'gone');
      for (const s of frame.selected) add(perLine(frame.text, s.from, s.to)[i], 'selected');
      for (const r of fresh[i] ?? []) add(r, 'fresh');
      if (find) for (let at = line.indexOf(find); at >= 0; at = line.indexOf(find, at + 1)) add({ from: at, to: at + find.length }, 'found');
      add(passed[i], 'passed');
      return out;
    });
    steps.push({ frame, group, marks, top, ms });
  };
  push(frames[0]!, -1, START_MS, [], [], []);
  let n = 0;
  groups.forEach((keys, g) => {
    const first = frames[n]!;
    keys.forEach((key, k) => {
      const before = frames[n]!;
      const after = frames[++n]!;
      if (key === '<C-d>') top = Math.min(top + HALF_SCREEN, Math.max(0, after.text.length - SCREEN_ROWS));
      if (key === '<C-u>') top = Math.max(0, top - HALF_SCREEN);
      const last = k === keys.length - 1;
      const typing = before.mode === 'insert' || before.mode === 'prompt';
      if ((key === '*' || key === '#') && !typing) find = wordAt(before.text[before.cursor.line]!, before.cursor.ch);
      if (key === '<CR>' && /^[/?]/.test(before.prompt ?? '')) find = before.prompt!.slice(1);
      const changed = before.text.join('\n') !== after.text.join('\n');
      const about = changed && before.mode !== 'insert' ? parts(before.text, after.text, [before.cursor, after.cursor]) : [];
      if (about.flat().some((r) => r.to > r.from)) push(before, g, ABOUT_MS, about, [], []);
      const at = offsets(after.text);
      const a = at[before.cursor.line]! + before.cursor.ch;
      const b = at[after.cursor.line]! + after.cursor.ch;
      // Straight up or down passes over no text.
      const moved = key !== 'j' && key !== 'k' && !changed && !typing && after.mode === 'normal' && Math.abs(a - b) > 1;
      push(
        after,
        g,
        last ? (first.mode === 'insert' ? TYPED_MS : READ_MS) : typing ? TYPE_MS : KEY_MS,
        [],
        changed && before.mode !== 'insert' ? parts(after.text, before.text, [before.cursor, after.cursor]) : [],
        moved ? perLine(after.text, Math.min(a, b), Math.max(a, b)) : [],
      );
    });
  });
  return steps;
}

/**
 * The commands each group starts, by the names levels teach them under; typed text has none. An operator on
 * a selection counts as the command that selected: its words say what d, c and y do then.
 */
export function demoCommands(groups: readonly (readonly Key[])[], frames: readonly DemoFrame[]): string[][] {
  const uses = splitCommands(groups.flat());
  let from = 0;
  let selecting: string[] = [];
  return groups.map((keys) => {
    const to = from + keys.length;
    const onSelection = frames[from]?.mode.startsWith('visual') && /^[dcy]$/.test(keys.join(''));
    const parts = onSelection ? selecting : uses.filter((u) => u.from >= from && u.from < to).flatMap((u) => u.parts);
    if (frames[from]?.mode === 'normal' && frames[to]?.mode.startsWith('visual')) selecting = parts;
    from = to;
    return keys.length === 1 && keys[0] === '<Esc>' ? ['<Esc>'] : parts;
  });
}
