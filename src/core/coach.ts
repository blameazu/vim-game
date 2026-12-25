import { applyMotion, initialCursor, samePos, type Frame, type MotionCommand, type MotionName } from './motions';
import { motionKeys, solveShortest } from './solver';
import { goalProgress } from './goals';
import type { Key, Level } from './types';
import { BY_NUMBER, isVisual, missedCommands, splitCommands } from './commands';

/** Why a better path works. Each code maps to one short sentence in i18n. */
export type WhyCode =
  | 'w' | 'b' | 'e' | 'dollar' | 'zero' | 'caret' | 'sticky' | 'wrapW' | 'direct'
  | 'find' | 'till' | 'repeatFind' | 'repeatFindBack' | 'count' | 'fileEdge' | 'paragraph' | 'percent' | 'search'
  | 'deleteOp' | 'changeOp' | 'textObject' | 'dot' | 'cInstead' | 'dInstead' | 'xInstead' | 'oneByOne'
  | 'ge' | 'lineStart' | 'column' | 'deleteThenType' | 'keepColumn' | 'visualOp' | 'saveOnce' | 'undone'
  | 'redo' | 'halfScreen' | 'number' | 'block' | 'jumpBack' | 'declaration' | 'insertPaste';

export type Habit =
  | 'repeatMove' | 'wordCrawl' | 'repeatX' | 'insertBackspace' | 'deleteThenType' | 'repeatChange'
  | 'visualOp' | 'earlyWq' | 'undone';

export type CoachTip =
  | { kind: 'beat'; player: number; recommended: number; isShortest: boolean; newBest: boolean }
  | { kind: 'matched'; player: number; isShortest: boolean }
  /** The path was as good as the recommended one; the rest went into slips the player fixed. */
  | { kind: 'slips'; player: number; clean: number; fixes: { key: Key; count: number }[] }
  | {
      kind: 'segment';
      /** 1-based target number. */
      goal: number;
      pattern: 'repeat' | 'backtrack' | 'generic';
      repeatKey?: Key;
      repeatCount?: number;
      playerKeys: Key[];
      betterKeys: Key[];
      why: WhyCode;
      /** Commands in the better keys that the player never used in this attempt. */
      missed: string[];
    }
  | {
      kind: 'habit';
      habit: Habit;
      key: Key;
      count: number;
      suggestion?: Key[];
      /** The player's keys the tip is about (deleteThenType, repeatChange, visualOp, earlyWq, undone). */
      playerKeys?: Key[];
      why: WhyCode;
      missed: string[];
    }
  | {
      kind: 'editLine';
      /** 1-based line where the changes happened. */
      line: number;
      playerKeys: Key[];
      betterKeys: Key[];
      why: WhyCode;
      missed: string[];
    }
  | { kind: 'compare'; player: number; recommended: number; betterKeys: Key[]; missed: string[] };

export interface KeyRange {
  from: number; // index of first key (inclusive)
  to: number; // index after last key (exclusive)
}

export interface CoachReport {
  tip: CoachTip;
  /** Key ranges to highlight in the replays. */
  playerRange?: KeyRange;
  betterRange?: KeyRange;
}

export interface PathData {
  keys: readonly Key[];
  /** frames[i] is the state after i keys (frames.length === keys.length + 1). */
  frames: readonly Frame[];
}

export interface CoachInput {
  level: Level;
  /** Commands the player has learned so far, including this level's. */
  learned: ReadonlySet<string>;
  player: PathData;
  better: PathData;
  /** Length of the best known (or proven shortest) path before this play. */
  bestLength: number;
  bestProven: boolean;
  /** What the level is about (see topicCommands). Defaults to the level's new commands. */
  topic?: ReadonlySet<string>;
}

function topicOf(input: CoachInput): ReadonlySet<string> {
  return input.topic ?? new Set(input.level.newCommands.flatMap((c) => c.keys.split(' ')).map((k) => (k === '1-9' ? 'count' : k)));
}

/** Split keys into one range per goal (keys pressed while that goal was current). */
export function segmentByGoal(level: Level, frames: readonly Frame[]): KeyRange[] {
  const progress = goalProgress(level, frames);
  const ranges: KeyRange[] = [];
  let segStart = 0;
  for (let i = 1; i < progress.length; i++) {
    if (progress[i]! > progress[i - 1]!) {
      ranges.push({ from: segStart, to: i });
      segStart = i;
    }
  }
  return ranges;
}

/** Positions of keys that are a whole command by themselves: not the j of dj, the l of fl, or the first j of 3j. */
function lone(keys: readonly Key[]): Set<number> {
  return new Set(splitCommands(keys).filter((c) => c.to - c.from === 1).map((c) => c.from));
}

function runs(keys: readonly Key[], pred: (k: Key, i: number) => boolean): { key: Key; from: number; to: number }[] {
  const out: { key: Key; from: number; to: number }[] = [];
  let i = 0;
  while (i < keys.length) {
    if (!pred(keys[i]!, i)) {
      i++;
      continue;
    }
    let j = i;
    while (j < keys.length && keys[j] === keys[i] && pred(keys[j]!, j)) j++;
    out.push({ key: keys[i]!, from: i, to: j });
    i = j;
  }
  return out;
}

const MOTION_NAMES: readonly MotionName[] = [
  'h', 'j', 'k', 'l', 'w', 'b', 'e', '0', '^', '$', 'gg', 'G', '{', '}', '%', 'f', 'F', 't', 'T', ';', ',', 'n',
  'ge', 'gE', '+', '-', '_', '|', '<C-d>', '<C-u>',
];

/** Explain a key sequence by its most useful command. */
export function explainKeys(keys: readonly Key[], frames?: readonly Frame[], offset = 0, prevKey?: Key): WhyCode {
  // Text typed in Insert mode or after : is not a command (`:s/a/b/` is no search,
  // `i3000` no count). A whole : command counts as one ":".
  const normal: Key[] = [];
  for (const use of splitCommands(keys)) {
    if (use.parts.some((p) => p.startsWith(':'))) normal.push(':');
    // Ctrl-r while typing pastes; in Normal mode it is redo.
    else if (use.parts[0]!.startsWith('<C-r>') && use.parts[0] !== '<C-r>') return 'insertPaste';
    else normal.push(...keys.slice(use.from, use.to));
  }
  // The letter after f, F, t, T or r is an argument, not a command (f, finds a comma).
  const commands: Key[] = [];
  for (let i = 0; i < normal.length; i++) {
    commands.push(normal[i]!);
    if (['f', 'F', 't', 'T', 'r'].includes(normal[i]!)) i++;
  }
  const has = (k: Key) => commands.includes(k);
  const joined = normal.join('');
  if (has('.')) return 'dot';
  if (has('<C-v>')) return 'block';
  if (has('<C-a>') || has('<C-x>')) return 'number';
  if (has('<C-r>')) return 'redo';
  if (joined.includes('gd')) return 'declaration';
  if (has('<C-o>') || has('<C-i>')) return 'jumpBack';
  if (/[dcy][ia][wW"'()bpt]/.test(joined)) return 'textObject';
  if (has('c')) return 'changeOp';
  if (has('d')) return 'deleteOp';
  if (has('/')) return 'search';
  if (has('<C-d>') || has('<C-u>')) return 'halfScreen';
  if (has('%')) return 'percent';
  if (has('{') || has('}')) return 'paragraph';
  if (has('G') || joined.includes('gg')) return 'fileEdge';
  if (has(',') && !has(';')) return 'repeatFindBack';
  if (has(';') || has(',')) return 'repeatFind';
  if (has('f') || has('F')) return 'find';
  if (has('t') || has('T')) return 'till';
  if (has('|')) return 'column';
  if (/g[eE]/.test(joined)) return 'ge';
  if (commands.some((k) => /^[1-9]$/.test(k))) return 'count';
  const jk = keys.findIndex((k) => k === 'j' || k === 'k');
  if (jk !== -1 && (keys.slice(0, jk).includes('$') || (jk === 0 && prevKey === '$'))) return 'sticky';
  // Only j and k, crossing a short line: Vim keeps the column, so no h or l is needed.
  if (frames && keys.length > 1 && keys.every((k) => k === 'j' || k === 'k')) {
    const seg = frames.slice(offset, offset + keys.length + 1);
    const end = seg[seg.length - 1]?.cursor.ch;
    if (seg.slice(1, -1).some((f) => f.cursor.ch !== end)) return 'keepColumn';
  }
  if (frames) {
    for (let i = 0; i < keys.length; i++) {
      const a = frames[offset + i];
      const b = frames[offset + i + 1];
      if (keys[i] === 'w' && a && b && a.cursor.line !== b.cursor.line) return 'wrapW';
    }
  }
  if (has('$')) return 'dollar';
  if (has('0')) return 'zero';
  if (has('^')) return 'caret';
  if (has('+') || has('-') || has('_')) return 'lineStart';
  if (has('e')) return 'e';
  if (has('w')) return 'w';
  if (has('b')) return 'b';
  return 'direct';
}

function learnedMotions(learned: ReadonlySet<string>): string[] {
  return [...MOTION_NAMES.filter((m) => learned.has(m)), ...(learned.has('count') ? ['count'] : [])];
}

/** Motions that delete to the right within one line. The others go left, or make d take whole lines (d_, dG). */
const DELETE_RIGHT: readonly MotionName[] = ['w', 'e', '$', '^', '%'];

interface Candidate {
  saving: number;
  report: CoachReport;
}

/** Runs of steps to look for a shorter way for, per play. */
const MAX_RUNS = 5;

function habitCandidates(input: CoachInput): Candidate[] {
  const { player, learned } = input;
  const keys = player.keys;
  const frames = player.frames;
  const modeBefore = (i: number) => frames[i]?.mode ?? 'normal';
  const out: Candidate[] = [];
  const motions = learnedMotions(learned);
  const alone = lone(keys);

  // Repeated single steps or word steps: ask the solver for a better learned motion.
  // A run that lands on a target is cut there: one jump over the target would miss it.
  const reached = input.level.kind === 'move' ? goalProgress(input.level, frames) : [];
  const steps = runs(keys, (k, i) => modeBefore(i) === 'normal' && 'hjklwbe'.includes(k) && k.length === 1 && alone.has(i)).flatMap((r) => {
    const parts = [];
    let from = r.from;
    for (let i = r.from + 1; i <= r.to; i++) {
      if (i < r.to && (reached[i] ?? 0) === (reached[i - 1] ?? 0)) continue;
      parts.push({ key: r.key, from, to: i });
      from = i;
    }
    return parts;
  });
  // The longest runs waste the most. Solving takes time, so a very long play does not ask about every one.
  const longest = steps.filter((r) => r.to - r.from >= 4).sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, MAX_RUNS);
  for (const r of longest) {
    const n = r.to - r.from;
    const isStep = 'hjkl'.includes(r.key);
    const from = frames[r.from]!.cursor;
    const to = frames[r.to]!.cursor;
    if (samePos(from, to)) continue;
    // Prefer a suggestion built from the level's own commands (what the level teaches);
    // fall back to anything learned.
    const own = new Set(splitCommands(input.better.keys).flatMap((c) => c.parts));
    const ownMotions = motions.filter((m) => own.has(m) || 'hjkl'.includes(m) || (m === 'count' && own.has('count')));
    const solve = (ms: string[]) => solveShortest(frames[r.from]!.text, from, [to], ms, { maxStates: 20_000 });
    const preferred = ownMotions.some((m) => !'hjkl'.includes(m)) ? solve(ownMotions) : null;
    const sol = preferred && preferred.length <= n - 2 ? preferred : solve(motions);
    if (!sol || sol.length > n - 2) continue;
    // After $, j or k Vim remembers a column that the solver does not know of: a j or k first would go there.
    const before = splitCommands(keys.slice(0, r.from)).at(-1)?.parts.at(-1) ?? '';
    const [head, ...rest] = splitCommands(sol.keys).map((c) => c.parts.at(-1)!);
    if (['$', 'j', 'k', '|'].includes(before) && (head === 'j' || head === 'k') && (head !== r.key || rest.length > 0)) continue;
    out.push({
      saving: n - sol.length,
      report: {
        tip: {
          kind: 'habit',
          habit: isStep ? 'repeatMove' : 'wordCrawl',
          key: r.key,
          count: n,
          suggestion: sol.keys,
          why: explainKeys(sol.keys),
          missed: missedCommands(keys, sol.keys),
        },
        playerRange: { from: r.from, to: r.to },
      },
    });
  }

  // Repeated x: same text in fewer keys with a count or d + motion.
  for (const r of runs(keys, (k, i) => k === 'x' && modeBefore(i) === 'normal' && alone.has(i))) {
    const n = r.to - r.from;
    if (n < 3) continue;
    const before = frames[r.from]!;
    const after = frames[r.to]!;
    const line = before.text[before.cursor.line]!;
    const ch = before.cursor.ch;
    const expected = line.slice(0, ch) + line.slice(ch + n);
    let suggestion: Key[] | undefined;
    if (ch + n <= line.length && after.text[before.cursor.line] === expected) {
      const options: Key[][] = [];
      if (learned.has('d')) {
        const s0 = initialCursor(before.cursor);
        const cmds: MotionCommand[] = DELETE_RIGHT.filter((m) => learned.has(m)).map((m) => ({ motion: m }));
        if (learned.has('count')) for (const m of ['w', 'e'] as const) if (learned.has(m)) for (let k = 2; k <= 9; k++) cmds.push({ motion: m, count: k });
        if (learned.has('f')) for (const c of new Set(line)) cmds.push({ motion: 'f', char: c });
        if (learned.has('t')) for (const c of new Set(line)) cmds.push({ motion: 't', char: c });
        for (const cmd of cmds) {
          const s = applyMotion(before.text, s0, cmd);
          if (s.line !== before.cursor.line) continue;
          // w has nowhere to go from the last word of the text: the cursor stops on its last letter, but dw takes that one too.
          if (cmd.motion === 'w' && s.line === before.text.length - 1 && s.ch === line.length - 1) continue;
          const inclusive = ['e', '$', '%', 'f', 't'].includes(cmd.motion);
          const end = inclusive ? s.ch + 1 : s.ch;
          if (s.ch > ch && end - ch === n) options.push(['d', ...motionKeys(cmd)]);
        }
      }
      // On a tie, prefer d + motion (stable sort): it names what is deleted.
      if (learned.has('count')) options.push([...String(n), 'x']);
      // Prefer options made of the level's own commands (d$ over d} when the level uses $).
      const own = new Set(splitCommands(input.better.keys).flatMap((c) => c.parts));
      const foreign = (o: Key[]) => splitCommands(o).flatMap((c) => c.parts).filter((p) => !own.has(p)).length;
      options.sort((a, b) => a.length - b.length || foreign(a) - foreign(b));
      const ownBest = options.find((o) => foreign(o) === 0);
      if (ownBest && ownBest.length < n) options.unshift(ownBest);
      suggestion = options[0] && options[0].length < n ? options[0] : undefined;
    }
    out.push({
      saving: suggestion ? n - suggestion.length : 0,
      report: {
        tip: {
          kind: 'habit',
          habit: 'repeatX',
          key: 'x',
          count: n,
          ...(suggestion ? { suggestion } : {}),
          why: suggestion ? explainKeys(suggestion) : 'oneByOne',
          missed: suggestion ? missedCommands(keys, suggestion) : [],
        },
        playerRange: { from: r.from, to: r.to },
      },
    });
  }

  // Deleting a lot with Backspace in Insert mode.
  for (const r of runs(keys, (k, i) => k === '<BS>' && modeBefore(i) === 'insert')) {
    const n = r.to - r.from;
    if (n < 5) continue;
    const why: WhyCode = learned.has('c') ? 'cInstead' : learned.has('d') ? 'dInstead' : 'xInstead';
    out.push({
      saving: n - 3,
      report: { tip: { kind: 'habit', habit: 'insertBackspace', key: '<BS>', count: n, why, missed: [] }, playerRange: { from: r.from, to: r.to } },
    });
  }
  out.push(...deleteThenType(input), ...repeatedChanges(input), ...visualOps(input), ...earlyWq(input), ...undone(input));
  return out;
}

/** Visual operators and the Normal operator (keys) that does the same with a motion. */
const LINE_OPS: Record<string, Key[]> = { d: ['d'], x: ['d'], X: ['d'], D: ['d'], c: ['c'], s: ['c'], S: ['c'], C: ['c'], y: ['y'], Y: ['y'], '>': ['>'], '<': ['<'], '=': ['='], 'g~': ['g', '~'], gu: ['g', 'u'], gU: ['g', 'U'] };
const CHAR_OPS: Record<string, Key[]> = { d: ['d'], x: ['d'], c: ['c'], s: ['c'], y: ['y'], 'g~': ['g', '~'], gu: ['g', 'u'], gU: ['g', 'U'] };
/** Motions whose end is part of the change, like the end of a Visual selection. */
const INCLUSIVE = new Set(['e', 'E', 'f', 't']);

/**
 * Selecting first and then pressing an operator, when the operator with a motion is shorter:
 * Vjjd -> d2j, Vggd -> dgg, veed -> d2e, vfxd -> dfx. Charwise selections across lines
 * (vjjd) are left alone: dj deletes whole lines, which is not the same.
 */
function visualOps(input: CoachInput): Candidate[] {
  const { player, learned } = input;
  const own = new Set(splitCommands(input.better.keys).flatMap((c) => c.parts));
  if (own.has('v') || own.has('V') || own.has('<C-v>')) return []; // the level is teaching Visual mode
  const keys = player.keys;
  const frames = player.frames;
  const cmds = splitCommands(keys);
  const found: { range: KeyRange; suggestion: Key[] }[] = [];
  for (let i = 0; i < cmds.length; i++) {
    const v = cmds[i]!;
    const kind = v.parts.length === 1 ? v.parts[0] : '';
    if ((kind !== 'v' && kind !== 'V') || frames[v.from]?.mode !== 'normal') continue;
    let j = i + 1;
    while (j < cmds.length && isVisual(frames[cmds[j]!.to]?.mode)) j++;
    const op = cmds[j];
    if (!op || op.parts.length !== 1) continue;
    const inner = cmds.slice(i + 1, j);
    if (inner.length === 0) continue;
    const start = frames[v.from]!.cursor;
    const head = frames[op.from]!.cursor;
    const text = frames[v.from]!.text;
    const used = op.to - v.from;
    let options: Key[][] = [];
    const ok = (ks: Key[]) => splitCommands(ks).flatMap((c) => c.parts).every((p) => learned.has(p));
    if (kind === 'V') {
      const opKeys = LINE_OPS[op.parts[0]!];
      if (!opKeys) continue;
      const n = Math.abs(head.line - start.line);
      if (n === 0) continue;
      const dir: Key = head.line > start.line ? 'j' : 'k';
      if (n === 1) options.push([...opKeys, dir]);
      else if (n <= 9) options.push([...opKeys, String(n), dir]);
      if (dir === 'j' && head.line === text.length - 1) options.push([...opKeys, 'G']);
      if (dir === 'k' && head.line === 0) options.push([...opKeys, 'g', 'g']);
    } else {
      const opKeys = CHAR_OPS[op.parts[0]!];
      if (!opKeys) continue;
      const first = inner[0]!;
      const motion = first.parts[0]!;
      if (!INCLUSIVE.has(motion)) continue;
      const char = motion === 'f' || motion === 't' ? keys[first.to - 1] : undefined;
      const same = inner.every((c) => c.parts.length === 1 && c.parts[0] === motion && keys[c.to - 1] === keys[first.to - 1]);
      if (!same) continue;
      const n = inner.length;
      if (n > 9) continue;
      const cmd: MotionCommand = { motion: motion as MotionName, ...(n > 1 ? { count: n } : {}), ...(char ? { char } : {}) };
      const end = applyMotion(text, initialCursor(start), cmd);
      if (samePos(end, start)) continue; // the motion found nothing, and d with it would delete nothing
      // The editor may report a forward Visual head one past the last selected character.
      if (end.line !== head.line || (head.ch !== end.ch && head.ch !== end.ch + 1)) continue;
      // Where the text shows the result (d, x, c), it must be exactly that range deleted.
      const after = frames[op.to]!.text;
      if (['d', 'x', 'c', 's'].includes(op.parts[0]!) && start.line === end.line) {
        const line = text[start.line]!;
        const expected = line.slice(0, start.ch) + line.slice(end.ch + 1);
        if (after[start.line] !== expected) continue;
      }
      // d over several lines with nothing before or after it takes the lines whole; v and d leave an empty line.
      const [from, to] = end.line < start.line ? [end, start] : [start, end];
      if (opKeys[0] === 'd' && from.line < to.line && !text[from.line]!.slice(0, from.ch).trim() && !text[to.line]!.slice(to.ch + 1).trim()) continue;
      options.push([...opKeys, ...(n > 1 ? [String(n)] : []), motion, ...(char ? [char] : [])]);
    }
    options = options.filter(ok).sort((a, b) => a.length - b.length);
    const best = options[0];
    if (best && best.length < used) found.push({ range: { from: v.from, to: op.to }, suggestion: best });
  }
  if (found.length === 0) return [];
  const first = found[0]!;
  const saving = found.reduce((n, f) => n + (f.range.to - f.range.from - f.suggestion.length), 0);
  return [
    {
      saving,
      report: {
        tip: {
          kind: 'habit',
          habit: 'visualOp',
          key: keys[first.range.from]!,
          count: found.length,
          suggestion: first.suggestion,
          playerKeys: keys.slice(first.range.from, first.range.to),
          why: 'visualOp',
          missed: missedCommands(keys, first.suggestion),
        },
        playerRange: first.range,
      },
    },
  ];
}

/** `:wq` before the text matches: it does not end the level, so every key of it is spent. */
function earlyWq(input: CoachInput): Candidate[] {
  const { keys, frames } = input.player;
  const early = splitCommands(keys).filter((c) => c.parts[0] === ':wq' && c.to < keys.length && frames[c.to]?.wq);
  if (early.length === 0) return [];
  const first = early[0]!;
  return [
    {
      saving: early.reduce((n, c) => n + c.to - c.from, 0),
      report: {
        tip: { kind: 'habit', habit: 'earlyWq', key: ':', count: early.length, playerKeys: keys.slice(first.from, first.to), why: 'saveOnce', missed: [] },
        playerRange: { from: first.from, to: first.to },
      },
    },
  ];
}

/** A change undone by `u` right after it (only moves in between): the change and the `u` were spent. */
function undone(input: CoachInput): Candidate[] {
  const { keys, frames } = input.player;
  const cmds = splitCommands(keys);
  const found: KeyRange[] = [];
  let spent = 0;
  for (let i = 0; i < cmds.length; i++) {
    const c = cmds[i]!;
    if (!c.parts.some((p) => CHANGES.has(p) && p !== 'u' && p !== '<C-r>') || frames[c.from]?.mode !== 'normal') continue;
    // The change runs to the next command (typing after i or c belongs to it).
    let j = i + 1;
    let moves = 0;
    while (j < cmds.length && !cmds[j]!.parts.some((p) => CHANGES.has(p)) && cmds[j]!.parts[0] !== ':wq') {
      moves += cmds[j]!.to - cmds[j]!.from;
      j++;
    }
    const u = cmds[j];
    // In Visual mode u is lowercase, not undo.
    if (!u || u.parts.length !== 1 || u.parts[0] !== 'u' || frames[u.from]?.mode !== 'normal') continue;
    const before = frames[c.from]!.text;
    const after = frames[u.to]!.text;
    if (before.length !== after.length || before.some((l, n) => l !== after[n])) continue;
    found.push({ from: c.from, to: u.to });
    spent += u.to - c.from - moves;
    i = j;
  }
  if (found.length === 0) return [];
  const first = found[0]!;
  return [
    {
      saving: spent,
      report: {
        tip: { kind: 'habit', habit: 'undone', key: 'u', count: found.length, playerKeys: keys.slice(first.from, first.to), why: 'undone', missed: [] },
        playerRange: first,
      },
    },
  ];
}

/** Keys that start typing; the change they begin runs to the next Esc. */
const TYPES = new Set(['i', 'a', 'A', 'I', 'o', 'O', 's', 'S', 'C', 'cc', 'c']);
/** Commands that change the text (u and Ctrl-r included: they break a run of equal changes). */
const CHANGES = new Set([...TYPES, 'd', 'dd', 'D', 'x', 'X', 'J', '~', 'p', 'P', 'r', '>', '<', '>>', '<<', '=', '==', 'gu', 'gU', 'guu', 'gUU', 'g~', 'g~~', 'u', '<C-r>', '<C-a>', '<C-x>']);

/**
 * Whether typing after a delete lands where c would have put it. Not when the delete did nothing (dfx without
 * an x), took whole lines (dj; c keeps an empty line), or reached the line end: there the cursor steps back
 * onto the letter before, so i types one place too early. For dd then O: not when the last line was deleted.
 */
function typesInPlace(before: Frame | undefined, after: Frame | undefined, name: string): boolean {
  if (!before || !after || before.cursor.line !== after.cursor.line) return false;
  if (name === 'cc') return before.text.length - 1 === after.text.length;
  if (before.text.length !== after.text.length) return false;
  const was = before.text[before.cursor.line]!;
  const now = after.text[after.cursor.line]!;
  if (now === was) return false;
  if (name === 'C') return true; // a and A type after the letter the cursor stepped back to
  const steppedBack = after.cursor.ch !== before.cursor.ch && after.cursor.ch === now.length - 1 && was.startsWith(now);
  return !steppedBack;
}

/**
 * dw takes the space after the word and cw leaves it: they only do the same when the player typed that
 * space again, or when there was none (the last word of a line).
 */
function retypesSpace({ keys, frames }: PathData, from: number, to: number, typing: number): boolean {
  const before = frames[from];
  const after = frames[to];
  if (!before || !after) return false;
  const { line, ch } = before.cursor;
  const removed = before.text[line]!.length - (after.text[line] ?? '').length;
  if (!/\s/.test(before.text[line]![ch + removed - 1] ?? '')) return true;
  const end = keys.indexOf('<Esc>', typing);
  return keys[(end < 0 ? keys.length : end) - 1] === '<Space>';
}

/**
 * Deleting and then starting to type at once: c + motion (or s, cc, C) does both.
 * dw i -> cw, x i -> s, dd O -> cc, D a -> C.
 */
function deleteThenType(input: CoachInput): Candidate[] {
  const { player, learned } = input;
  const keys = player.keys;
  const uses = splitCommands(keys);
  const found: { from: number; to: number; suggestion: Key[]; name: string }[] = [];
  for (let u = 0; u + 1 < uses.length; u++) {
    const a = uses[u]!;
    const b = uses[u + 1]!;
    if (b.from !== a.to || b.parts.length !== 1) continue;
    const entry = b.parts[0]!;
    const del = keys.slice(a.from, a.to);
    const ops = a.parts.filter((p) => p !== 'count');
    let suggestion: Key[] | null = null;
    let name = '';
    if (ops[0] === 'd' && ops.length === 2 && entry === 'i') {
      if (/^w$/i.test(ops[1]!) && !retypesSpace(player, a.from, a.to, b.to)) continue;
      const at = del.indexOf('d');
      suggestion = [...del.slice(0, at), 'c', ...del.slice(at + 1)];
      name = 'c';
    } else if (ops.length === 1 && ops[0] === 'x' && entry === 'i') {
      suggestion = del.map((k) => (k === 'x' ? 's' : k));
      name = 's';
    } else if (ops.length === 1 && ops[0] === 'dd' && entry === 'O') {
      suggestion = [...del.slice(0, -2), 'c', 'c'];
      name = 'cc';
    } else if (ops.length === 1 && ops[0] === 'D' && (entry === 'a' || entry === 'A') && del.length === 1) {
      suggestion = ['C'];
      name = 'C';
    }
    if (suggestion && learned.has(name) && typesInPlace(player.frames[a.from], player.frames[a.to], name)) found.push({ from: a.from, to: b.to, suggestion, name });
  }
  const first = found[0];
  if (!first) return [];
  return [
    {
      saving: found.length,
      report: {
        tip: {
          kind: 'habit',
          habit: 'deleteThenType',
          key: keys[first.to - 1]!,
          count: found.length,
          suggestion: first.suggestion,
          playerKeys: keys.slice(first.from, first.to),
          why: 'deleteThenType',
          missed: missedCommands(keys, first.suggestion),
        },
        playerRange: { from: first.from, to: first.to },
      },
    },
  ];
}

/** Commands that end a piece of an edit path: any change, a repeat, a macro or an Ex command. */
const PIECE_ENDS = new Set([...CHANGES, '.', '@', '@@', '@:', ':s', ':%s', ':g', ':v', ':norm', ':sort', ':%s///c', ":'<,'>s", ":'<,'>sort", BY_NUMBER]);

export interface EditPiece extends KeyRange {
  /** Line of the cursor when the change starts (0-based, as numbered in the starting text). -1 on an added line. */
  line: number;
}

/**
 * For each frame, which line of the starting text each line is (-1 for an added one). Once a path deletes or
 * adds a line, the numbers below shift, and two paths that do so at different times cannot be compared by them.
 */
function startingLines(frames: readonly Frame[]): number[][] {
  let ids = frames[0]?.text.map((_, i) => i) ?? [];
  return frames.map((f, i) => {
    const a = frames[i - 1]?.text ?? f.text;
    const b = f.text;
    if (a.length === b.length) return ids;
    let top = 0;
    while (top < a.length && top < b.length && a[top] === b[top]) top++;
    let end = 0;
    while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    const kept = ids.slice(top, a.length - end);
    const middle = Array.from({ length: b.length - end - top }, (_, k) => kept[k] ?? -1);
    ids = [...ids.slice(0, top), ...middle, ...ids.slice(a.length - end)];
    return ids;
  });
}

/** Cut an edit path into pieces that each end with one change: the moves to get there and the change itself. */
export function editPieces(keys: readonly Key[], frames: readonly Frame[]): EditPiece[] {
  const out: EditPiece[] = [];
  const lines = startingLines(frames);
  let start = 0;
  for (const use of splitCommands(keys)) {
    if (!use.parts.some((p) => PIECE_ENDS.has(p))) continue;
    let to = use.to;
    if (use.parts.some((p) => TYPES.has(p))) {
      const esc = keys.indexOf('<Esc>', use.to);
      to = esc < 0 ? keys.length : esc + 1;
    }
    if (to <= start) continue;
    out.push({ line: lines[use.from]?.[frames[use.from]!.cursor.line] ?? 0, from: start, to });
    start = to;
  }
  return out;
}

/** On edit levels: the line where the player spent the most keys more than the better path. */
function editLineCandidate(input: CoachInput): Candidate | null {
  const { level, player, better } = input;
  if (level.kind !== 'edit') return null;
  const byLine = (path: PathData) => {
    const m = new Map<number, EditPiece[]>();
    for (const p of editPieces(path.keys, path.frames)) if (p.line >= 0) m.set(p.line, [...(m.get(p.line) ?? []), p]);
    return m;
  };
  const mine = byLine(player);
  const ref = byLine(better);
  // With every change on one line, this would only repeat the whole-path comparison.
  if (ref.size < 2) return null;
  const cost = (ps: EditPiece[]) => ps.reduce((n, p) => n + p.to - p.from, 0);
  const keysOf = (path: PathData, ps: EditPiece[]) => ps.flatMap((p) => path.keys.slice(p.from, p.to));
  let best: { line: number; diff: number } | null = null;
  for (const [line, ps] of mine) {
    const rs = ref.get(line);
    if (!rs) continue;
    const diff = cost(ps) - cost(rs);
    if (diff > 0 && (!best || diff > best.diff)) best = { line, diff };
  }
  if (!best) return null;
  const ps = mine.get(best.line)!;
  const rs = ref.get(best.line)!;
  const playerKeys = keysOf(player, ps);
  const betterKeys = keysOf(better, rs);
  const missed = missedCommands(player.keys, betterKeys);
  // The player already used every command of the better keys on this line: the
  // waste is the route (a detour), not a command they lack.
  const why = missedCommands(playerKeys, betterKeys).length === 0 ? 'direct' : explainKeys(betterKeys);
  return {
    saving: best.diff,
    report: {
      tip: { kind: 'editLine', line: best.line + 1, playerKeys, betterKeys, why, missed },
      playerRange: { from: ps[0]!.from, to: ps.at(-1)!.to },
      betterRange: { from: rs[0]!.from, to: rs.at(-1)!.to },
    },
  };
}

/** The same change typed out again right after itself, when `.` would repeat it. */
function repeatedChanges(input: CoachInput): Candidate[] {
  const { player, learned } = input;
  if (!learned.has('.')) return [];
  const keys = player.keys;
  const changes: { from: number; to: number; text: string }[] = [];
  for (const use of splitCommands(keys)) {
    if (!use.parts.some((p) => CHANGES.has(p)) || use.parts.includes('.')) continue;
    let to = use.to;
    if (use.parts.some((p) => TYPES.has(p))) {
      const esc = keys.indexOf('<Esc>', use.to);
      if (esc < 0) continue;
      to = esc + 1;
    }
    const slice = keys.slice(use.from, to);
    // After a Visual change . takes the same number of letters, not the next word: vec on foo, then on total.
    const mode = player.frames[use.from]?.mode;
    const visual = mode === 'visual' || mode === 'visual block';
    changes.push({ from: use.from, to, text: use.parts.includes('u') || use.parts.includes('<C-r>') || visual ? '' : slice.join('\u0000') });
  }
  const out: Candidate[] = [];
  for (let i = 0; i < changes.length; ) {
    let j = i + 1;
    while (j < changes.length && changes[i]!.text !== '' && changes[j]!.text === changes[i]!.text) j++;
    const n = j - i;
    const len = changes[i]!.to - changes[i]!.from;
    const saving = (n - 1) * (len - 1);
    if (n >= 2 && saving >= 2) {
      const c = changes[i]!;
      out.push({
        saving,
        report: {
          tip: {
            kind: 'habit',
            habit: 'repeatChange',
            key: keys[c.from]!,
            count: n,
            suggestion: ['.'],
            playerKeys: keys.slice(c.from, c.to),
            why: 'dot',
            missed: missedCommands(keys, ['.']),
          },
          playerRange: { from: changes[i + 1]!.from, to: changes[j - 1]!.to },
        },
      });
    }
    i = j;
  }
  return out;
}

function segmentCandidate(input: CoachInput): Candidate | null {
  const { level, player, better } = input;
  if (level.kind !== 'move') return null;
  const mine = segmentByGoal(level, player.frames);
  const ref = segmentByGoal(level, better.frames);
  let focus = -1;
  let bestDiff = -Infinity;
  for (let g = 0; g < level.goals.length; g++) {
    const a = mine[g];
    const b = ref[g];
    if (!a || !b) continue;
    const diff = a.to - a.from - (b.to - b.from);
    if (diff > bestDiff) {
      bestDiff = diff;
      focus = g;
    }
  }
  if (focus < 0 || bestDiff <= 0) return null;
  const pr = mine[focus]!;
  const br = ref[focus]!;
  const segKeys = player.keys.slice(pr.from, pr.to);
  const alone = lone(player.keys);
  const stepRuns = runs(segKeys, (k, i) => 'hjklwbe'.includes(k) && k.length === 1 && alone.has(pr.from + i));
  const run = stepRuns.reduce<{ key: Key; count: number } | null>(
    (best, r) => (!best || r.to - r.from > best.count ? { key: r.key, count: r.to - r.from } : best),
    null,
  );
  const seen = new Set<string>();
  let backtrack = false;
  let prev = '';
  for (let i = pr.from; i <= pr.to; i++) {
    const c = player.frames[i]!.cursor;
    const key = `${c.line},${c.ch}`;
    if (key !== prev && seen.has(key)) backtrack = true;
    seen.add(key);
    prev = key;
  }
  const betterKeys = better.keys.slice(br.from, br.to);
  // When the better path also only steps with h j k l, using the same key, the waste is the route,
  // not the repeats: "you pressed h 4 times" would blame keys the better path uses too.
  const sameSteps = !!run && betterKeys.includes(run.key) && betterKeys.every((k) => k.length === 1 && 'hjkl'.includes(k));
  let pattern: 'repeat' | 'backtrack' | 'generic' = 'generic';
  if (sameSteps) pattern = backtrack ? 'backtrack' : 'generic';
  else if (run && run.count >= 4) pattern = 'repeat';
  else if (backtrack) pattern = 'backtrack';
  else if (run && run.count >= 3) pattern = 'repeat';
  return {
    saving: bestDiff,
    report: {
      tip: {
        kind: 'segment',
        goal: focus + 1,
        pattern,
        ...(pattern === 'repeat' && run ? { repeatKey: run.key, repeatCount: run.count } : {}),
        playerKeys: segKeys,
        betterKeys,
        why: explainKeys(betterKeys, better.frames, br.from, br.from > 0 ? better.keys[br.from - 1] : undefined),
        // A segment can depend on earlier keys (j after $): then name what the better path used up to here.
        missed: missedCommands(player.keys, betterKeys).length ? missedCommands(player.keys, betterKeys) : missedCommands(player.keys, better.keys.slice(0, br.to)),
      },
      playerRange: pr,
      betterRange: br,
    },
  };
}

/**
 * The player's keys without the slips they took back: letters removed with Backspace, changes undone with u,
 * and an Esc that had nothing to do. What is left is the way they chose.
 */
export function withoutSlips({ keys, frames }: PathData): { clean: Key[]; fixes: { key: Key; count: number }[]; first?: KeyRange } {
  const kept: number[] = [];
  const count = new Map<Key, number>();
  let first: KeyRange | undefined;
  const undoes = new Set(splitCommands(keys).filter((c) => c.parts.length === 1 && c.parts[0] === 'u').map((c) => c.from));
  const starts = new Set(splitCommands(keys).map((c) => c.from));
  const same = (a: Frame, b: Frame) => a.text.length === b.text.length && a.text.every((l, i) => l === b.text[i]);
  const typed = (f: Frame) => f.mode === 'insert' || f.mode === 'prompt';
  keys.forEach((key, i) => {
    const before = frames[i];
    const after = frames[i + 1];
    let from = -1;
    if (before && after) {
      const last = kept.at(-1);
      if (key === '<BS>' && last !== undefined && typed(before) && frames[last]!.mode === before.mode && keys[last] !== '<Esc>') from = last;
      else if (key === '<Esc>' && before.mode === 'normal' && samePos(before.cursor, after.cursor) && same(before, after)) from = i;
      else if (undoes.has(i) && before.mode === 'normal' && !same(before, after)) {
        // Back to the command that made the change, over any moves since.
        for (let n = kept.length - 1; n >= 0; n--) {
          const f = frames[kept[n]!]!;
          if (starts.has(kept[n]!) && f.mode === 'normal' && same(f, after)) {
            if (samePos(f.cursor, after.cursor)) from = kept[n]!;
            break;
          }
        }
      }
    }
    if (from < 0) {
      kept.push(i);
      return;
    }
    while (kept.length > 0 && kept.at(-1)! >= from) kept.pop();
    count.set(key, (count.get(key) ?? 0) + 1);
    first ??= { from, to: i + 1 };
  });
  return { clean: kept.map((i) => keys[i]!), fixes: [...count].map(([key, n]) => ({ key, count: n })), ...(first ? { first } : {}) };
}

/** Pick the single most useful tip for a finished level. */
export function coach(input: CoachInput): CoachReport {
  const p = input.player.keys.length;
  const r = input.better.keys.length;
  const isShortest = input.bestProven && p <= input.bestLength;
  const newBest = !input.bestProven && p < input.bestLength;
  if (p < r || newBest) return { tip: { kind: 'beat', player: p, recommended: r, isShortest, newBest } };
  if (p === r) return { tip: { kind: 'matched', player: p, isShortest } };
  const { clean, fixes, first } = withoutSlips(input.player);
  // On a move level, as many keys is as good a route. An edit in other keys may still hold a habit worth naming.
  const asGood = input.level.kind === 'move' ? clean.length <= r : clean.join() === input.better.keys.join();
  if (asGood && first) return { tip: { kind: 'slips', player: p, clean: clean.length, fixes }, playerRange: first };

  const all = habitCandidates(input);
  const seg = segmentCandidate(input) ?? editLineCandidate(input);
  if (seg) all.push({ ...seg, saving: seg.saving + 0.5 }); // prefer the path comparison on ties
  // Teach what the level is about: skip tips whose missed commands are all outside the
  // recommended path (9x when the level teaches c). The whole-path comparison remains.
  const own = new Set(splitCommands(input.better.keys).flatMap((c) => c.parts));
  // Delete-then-type and repeated changes are about the player's own keys, so they always apply.
  const candidates = all.filter((c) => {
    const t = c.report.tip;
    if (t.kind === 'habit' && ['deleteThenType', 'repeatChange', 'visualOp', 'earlyWq', 'undone'].includes(t.habit)) return true;
    const missed = 'missed' in c.report.tip ? c.report.tip.missed : [];
    return missed.length === 0 || missed.some((m) => own.has(m));
  });
  // A habit names the exact keys; the line comparison is for when no habit applies.
  if (candidates.some((c) => c.report.tip.kind === 'habit' && c.saving > 0)) {
    const i = candidates.findIndex((c) => c.report.tip.kind === 'editLine');
    if (i >= 0) candidates.splice(i, 1);
  }
  candidates.sort((a, b) => b.saving - a.saving);
  // Name the level's own topic first among the missed commands.
  const allMissed = missedCommands(input.player.keys, input.better.keys, 99);
  const topic = topicOf(input);
  const missed = [...allMissed.filter((m) => topic.has(m)), ...allMissed.filter((m) => !topic.has(m))].slice(0, 2);
  const compare: CoachReport = {
    tip: { kind: 'compare', player: p, recommended: r, betterKeys: [...input.better.keys], missed },
  };
  // The level's topic comes first: the best tip that names it, else the whole-path comparison if that does.
  // Only topic commands this level's recommended path really uses.
  const fresh = new Set([...topicOf(input)].filter((m) => own.has(m)));
  const names = (r: CoachReport) => ('missed' in r.tip ? r.tip.missed : []).some((m) => fresh.has(m));
  const onTopic = candidates.filter((c) => names(c.report) && c.saving > 0);
  if (onTopic.length) return onTopic[0]!.report;
  if (names(compare)) return compare;
  const best = candidates[0];
  // s for xi saves 8 of 210 keys when one :s does the whole job: then the other command is the lesson.
  const outside = best && 'missed' in best.report.tip && best.report.tip.missed.length > 0 && !best.report.tip.missed.some((m) => own.has(m));
  if (outside && missed.length > 0 && p > 5 * r && best.saving * 10 < p - r) return compare;
  if (best && best.saving > 0) return best.report;
  // A habit with nothing better to suggest only wins when the comparison names nothing either.
  if (best && best.report.tip.kind === 'habit' && missed.length === 0) return best.report;
  return compare;
}
