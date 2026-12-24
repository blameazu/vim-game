import { splitCommands } from './commands';
import { toChange, type Range } from './diff';
import type { Frame } from './motions';
import type { Key } from './types';

/** A frame of a demonstration, with what is selected (Visual mode, or the match `:s` asks about) as places in the text. */
export interface DemoFrame extends Frame {
  selected: readonly Range[];
}

/** What a stretch of text is at a moment: about to go, selected, just put in, a search match, or passed over. */
export type DemoMark = 'gone' | 'selected' | 'fresh' | 'found' | 'passed';

export interface DemoStep {
  frame: DemoFrame;
  /** The group being pressed, and how many keys of it are down. -1 before the first key. */
  group: number;
  /** Per line, what each stretch is. Earlier entries win where they overlap. */
  marks: readonly (readonly (Range & { mark: DemoMark })[])[];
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

const wordAt = (line: string, ch: number): string => [...line.matchAll(/\w+/g)].find((m) => ch < m.index + m[0].length)?.[0] ?? '';

/** Turn recorded frames (one before the first key, then one per key) into steps to show one after another. */
export function demoSteps(groups: readonly (readonly Key[])[], frames: readonly DemoFrame[]): DemoStep[] {
  const steps: DemoStep[] = [];
  let find = '';
  const push = (frame: DemoFrame, group: number, ms: number, about: Range[][], fresh: Range[][], passed: Range[]) => {
    const marks = frame.text.map((line, i) => {
      const out: (Range & { mark: DemoMark })[] = [];
      const add = (r: Range | undefined, mark: DemoMark) => r && r.to > r.from && out.push({ from: r.from, to: r.to, mark });
      for (const r of about[i] ?? []) add(r, 'gone');
      for (const s of frame.selected) add(perLine(frame.text, s.from, s.to)[i], 'selected');
      for (const r of fresh[i] ?? []) add(r, 'fresh');
      if (find) for (let at = line.indexOf(find); at >= 0; at = line.indexOf(find, at + 1)) add({ from: at, to: at + find.length }, 'found');
      add(passed[i], 'passed');
      return out;
    });
    steps.push({ frame, group, marks, ms });
  };
  push(frames[0]!, -1, START_MS, [], [], []);
  let n = 0;
  groups.forEach((keys, g) => {
    const first = frames[n]!;
    keys.forEach((key, k) => {
      const before = frames[n]!;
      const after = frames[++n]!;
      const last = k === keys.length - 1;
      const typing = before.mode === 'insert' || before.mode === 'prompt';
      if ((key === '*' || key === '#') && !typing) find = wordAt(before.text[before.cursor.line]!, before.cursor.ch);
      if (key === '<CR>' && /^[/?]/.test(before.prompt ?? '')) find = before.prompt!.slice(1);
      const changed = before.text.join('\n') !== after.text.join('\n');
      const about = changed && before.mode !== 'insert' ? toChange(before.text, after.text) : [];
      if (about.flat().some((r) => r.to > r.from)) push(before, g, ABOUT_MS, about, [], []);
      const at = offsets(after.text);
      const a = at[before.cursor.line]! + before.cursor.ch;
      const b = at[after.cursor.line]! + after.cursor.ch;
      const moved = !changed && !typing && after.mode === 'normal' && Math.abs(a - b) > 1;
      push(
        after,
        g,
        last ? (first.mode === 'insert' ? TYPED_MS : READ_MS) : typing ? TYPE_MS : KEY_MS,
        [],
        changed && before.mode !== 'insert' ? toChange(after.text, before.text) : [],
        moved ? perLine(after.text, Math.min(a, b), Math.max(a, b)) : [],
      );
    });
  });
  return steps;
}

/** The commands each group starts, by the names levels teach them under. A group of typed text has none. */
export function demoCommands(groups: readonly (readonly Key[])[]): string[][] {
  const uses = splitCommands(groups.flat());
  let from = 0;
  return groups.map((keys) => {
    const to = from + keys.length;
    const parts = uses.filter((u) => u.from >= from && u.from < to).flatMap((u) => u.parts);
    from = to;
    return keys.length === 1 && keys[0] === '<Esc>' ? ['<Esc>'] : parts;
  });
}
