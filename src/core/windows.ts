import type { Key, Localized } from './types';

/**
 * Split windows (stage 50): what Ctrl-W does to a window layout. Pure: a window shows one file with
 * its cursor on the first character. Checked against real Vim (scripts/windows-vim.ts) with its
 * defaults: a new window opens above or on the left, and all windows get equal room.
 */
export interface Pane {
  id: number;
  file: string;
}
export interface Split {
  /** `row`: side by side. `col`: on top of each other. */
  dir: 'row' | 'col';
  kids: Layout[];
}
export type Layout = Pane | Split;

export interface WindowState {
  layout: Layout;
  /** The id of the window with the cursor. */
  active: number;
  nextId: number;
}

/** The second keys of Ctrl-W the game knows. */
export const WINDOW_COMMANDS = ['h', 'j', 'k', 'l', 'w', 'v', 's', 'c', 'o'] as const;
export type WindowCommand = (typeof WINDOW_COMMANDS)[number];

/** More windows than this do not fit on the screen. */
export const MAX_WINDOWS = 6;

const isPane = (l: Layout): l is Pane => 'file' in l;

/** Windows in the order Ctrl-W w visits them. */
export function panes(l: Layout): Pane[] {
  return isPane(l) ? [l] : l.kids.flatMap(panes);
}

/** Windows next to each other in one direction: a frame gets room for that many. */
export function span(l: Layout, dir: 'row' | 'col'): number {
  if (isPane(l)) return 1;
  const n = l.kids.map((k) => span(k, dir));
  return l.dir === dir ? n.reduce((a, b) => a + b, 0) : Math.max(...n);
}

/** Frames from the root down to the window. */
function pathTo(l: Layout, id: number): Layout[] | null {
  if (isPane(l)) return l.id === id ? [l] : null;
  for (const k of l.kids) {
    const p = pathTo(k, id);
    if (p) return [l, ...p];
  }
  return null;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function boxes(l: Layout, box: Box = { x: 0, y: 0, w: 1, h: 1 }, out = new Map<Layout, Box>()): Map<Layout, Box> {
  out.set(l, box);
  if (isPane(l)) return out;
  const total = span(l, l.dir);
  let done = 0;
  for (const k of l.kids) {
    const part = span(k, l.dir) / total;
    boxes(k, l.dir === 'row' ? { ...box, x: box.x + done * box.w, w: part * box.w } : { ...box, y: box.y + done * box.h, h: part * box.h }, out);
    done += part;
  }
  return out;
}

const NEAR = 1e-6;

/** The window Vim goes to with h j k l, or null at the edge. */
function neighbor(s: WindowState, dir: 'row' | 'col', back: boolean): number | null {
  const path = pathTo(s.layout, s.active)!;
  const box = boxes(s.layout);
  const from = box.get(path[path.length - 1]!)!;
  let target: Layout | undefined;
  for (let i = path.length - 2; i >= 0 && !target; i--) {
    const frame = path[i] as Split;
    if (frame.dir === dir) target = frame.kids[frame.kids.indexOf(path[i + 1]!) + (back ? -1 : 1)];
  }
  if (!target) return null;
  const end = (k: Layout): number => (dir === 'row' ? box.get(k)!.y + box.get(k)!.h : box.get(k)!.x + box.get(k)!.w);
  const at = dir === 'row' ? from.y : from.x;
  while (!isPane(target)) {
    const kids: Layout[] = target.kids;
    if (target.dir === dir) target = back ? kids[kids.length - 1]! : kids[0]!;
    else {
      // Across the split: the window level with the cursor (the top left corner of this one).
      target = kids.find((k) => end(k) > at + NEAR) ?? kids[kids.length - 1]!;
    }
  }
  return target.id;
}

function insert(l: Layout, id: number, dir: 'row' | 'col', fresh: number): Layout {
  if (isPane(l)) return l.id === id ? { dir, kids: [{ id: fresh, file: l.file }, l] } : l;
  // A split in the same direction joins the row or column that is already there.
  if (l.dir === dir)
    return { dir, kids: l.kids.flatMap((k) => (isPane(k) && k.id === id ? [{ id: fresh, file: k.file }, k] : [insert(k, id, dir, fresh)])) };
  return { ...l, kids: l.kids.map((k) => insert(k, id, dir, fresh)) };
}

function remove(l: Layout, id: number): Layout | null {
  if (isPane(l)) return l.id === id ? null : l;
  const kids = l.kids.flatMap((k) => {
    const r = remove(k, id);
    if (!r) return [];
    return !isPane(r) && r.dir === l.dir ? r.kids : [r];
  });
  return kids.length === 1 ? kids[0]! : { ...l, kids };
}

/** Run one Ctrl-W command. The same state object means nothing happened. */
export function runWindow(s: WindowState, cmd: WindowCommand): WindowState {
  const all = panes(s.layout);
  switch (cmd) {
    case 'h':
    case 'j':
    case 'k':
    case 'l': {
      const to = neighbor(s, cmd === 'h' || cmd === 'l' ? 'row' : 'col', cmd === 'h' || cmd === 'k');
      return to === null ? s : { ...s, active: to };
    }
    case 'w':
      return all.length === 1 ? s : { ...s, active: all[(all.findIndex((p) => p.id === s.active) + 1) % all.length]!.id };
    case 'v':
    case 's':
      if (all.length >= MAX_WINDOWS) return s;
      return { layout: insert(s.layout, s.active, cmd === 'v' ? 'row' : 'col', s.nextId), active: s.nextId, nextId: s.nextId + 1 };
    case 'c': {
      // Vim does not close the last window.
      if (all.length === 1) return s;
      const path = pathTo(s.layout, s.active)!;
      const { kids } = path[path.length - 2] as Split;
      const i = kids.indexOf(path[path.length - 1]!);
      // The next window takes the room, or the one before at the end.
      const heir = panes(kids[i + 1] ?? kids[i - 1]!)[0]!;
      return { ...s, layout: remove(s.layout, s.active)!, active: heir.id };
    }
    case 'o':
      return all.length === 1 ? s : { ...s, layout: all.find((p) => p.id === s.active)! };
  }
}

/**
 * Read a layout from short text: `|` is side by side, `/` is one above the other, parentheses group:
 * `a.js|(b.js/c.js)`. A `*` marks the window with the cursor (the first one without it).
 */
export function parseLayout(text: string): WindowState {
  let i = 0;
  let id = 0;
  let active = 0;
  const item = (): Layout => {
    if (text[i] === '(') {
      i++;
      const l = group();
      if (text[i++] !== ')') throw new Error(`layout: ) expected in ${text}`);
      return l;
    }
    const name = /^[^|/()]+/.exec(text.slice(i))?.[0];
    if (!name) throw new Error(`layout: file expected in ${text}`);
    i += name.length;
    if (name.endsWith('*')) active = id;
    return { id: id++, file: name.replace('*', '') };
  };
  const group = (): Layout => {
    const kids = [item()];
    const sep = text[i];
    while (i < text.length && (text[i] === '|' || text[i] === '/')) {
      if (text[i] !== sep) throw new Error(`layout: mix | and / with parentheses in ${text}`);
      i++;
      kids.push(item());
    }
    return kids.length === 1 ? kids[0]! : { dir: sep === '|' ? 'row' : 'col', kids };
  };
  const layout = group();
  if (i < text.length) throw new Error(`layout: unexpected ${text[i]} in ${text}`);
  return { layout, active, nextId: id };
}

/** The layout as text again: equal text means the same windows, files and cursor. */
export function layoutText(s: WindowState): string {
  const show = (l: Layout, top: boolean): string => {
    if (isPane(l)) return l.file + (l.id === s.active ? '*' : '');
    const inner = l.kids.map((k) => show(k, false)).join(l.dir === 'row' ? '|' : '/');
    return top ? inner : `(${inner})`;
  };
  return show(s.layout, true);
}

export interface WindowLevel {
  id: string;
  version: number;
  title: Localized;
  intro: Localized[];
  newCommands: { keys: string; description: Localized }[];
  /** See parseLayout. */
  start: string;
  /**
   * What to reach, in order. `file`: put the cursor in the window with that file.
   * `layout`: these windows, with the cursor in the one marked `*`.
   */
  goals: WindowGoal[];
  allowed: WindowCommand[];
  recommended: { commands: WindowCommand[]; reason: Localized };
  hints: [Localized, Localized];
}
export type WindowGoal = { file: string } | { layout: string };

export function goalMet(s: WindowState, goal: WindowGoal): boolean {
  if ('layout' in goal) return layoutText(s) === goal.layout;
  return panes(s.layout).find((p) => p.id === s.active)!.file === goal.file;
}

/** Each command is two keys: Ctrl-W and a letter. */
export const windowKeys = (commands: readonly WindowCommand[]): Key[] => commands.flatMap((c) => ['<C-w>', c]);

/** Fewest commands from here to every goal in order (breadth first, so it is proven), or null. */
export function shortestWindows(start: WindowState, goals: readonly WindowGoal[], allowed: readonly WindowCommand[], limit = 8): WindowCommand[] | null {
  interface Node {
    s: WindowState;
    goal: number;
    path: WindowCommand[];
  }
  if (goals.length === 0) return [];
  const seen = new Set([`0 ${layoutText(start)}`]);
  let level: Node[] = [{ s: start, goal: 0, path: [] }];
  for (let depth = 0; depth < limit && level.length; depth++) {
    const next: Node[] = [];
    for (const n of level)
      for (const c of allowed) {
        const s = runWindow(n.s, c);
        if (s === n.s) continue;
        const goal = n.goal + (goalMet(s, goals[n.goal]!) ? 1 : 0);
        const path = [...n.path, c];
        if (goal === goals.length) return path;
        const key = `${goal} ${layoutText(s)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ s, goal, path });
      }
    level = next;
  }
  return null;
}

export interface WindowPart {
  /** Which goal, from 0. */
  goal: number;
  used: Key[];
  /** The fewest keys from where the player stood to that goal. */
  shortest: Key[];
}

/** Replay the keys and compare each goal's part with the shortest way from where it began. */
export function coachWindows(level: WindowLevel, keys: readonly Key[]): WindowPart[] {
  const parts: WindowPart[] = [];
  let s = parseLayout(level.start);
  let from = s;
  let used: Key[] = [];
  let waiting = false;
  for (const k of keys) {
    if (parts.length === level.goals.length) break;
    used.push(k);
    if (!waiting) {
      waiting = k === '<C-w>';
      continue;
    }
    waiting = false;
    if (!(WINDOW_COMMANDS as readonly string[]).includes(k)) continue;
    const next = runWindow(s, k as WindowCommand);
    if (next === s) continue;
    s = next;
    if (!goalMet(s, level.goals[parts.length]!)) continue;
    const goal = parts.length;
    parts.push({ goal, used, shortest: windowKeys(shortestWindows(from, [level.goals[goal]!], level.allowed) ?? []) });
    from = s;
    used = [];
  }
  return parts;
}

export type WindowInput =
  | { kind: 'prefix' }
  | { kind: 'command'; key: string }
  /** Esc or Ctrl-C after Ctrl-W: Vim forgets the Ctrl-W. */
  | { kind: 'cancel' }
  | { kind: 'other' };

/** What a key press means here. `waiting`: Ctrl-W was pressed and the next key is its command. */
export function readWindowKey(e: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean }, waiting: boolean): WindowInput {
  if (e.altKey || e.metaKey) return { kind: 'other' };
  const key = e.ctrlKey ? e.key.toLowerCase() : e.key;
  if (!waiting) return e.ctrlKey && key === 'w' ? { kind: 'prefix' } : { kind: 'other' };
  if (key === 'Escape' || (e.ctrlKey && (key === 'c' || key === 'escape'))) return { kind: 'cancel' };
  if (key.length !== 1) return { kind: 'other' };
  // Ctrl may stay down for the second key. Ctrl-W q closes a window like Ctrl-W c.
  return { kind: 'command', key: key === 'q' ? 'c' : key };
}
