import { isVisual, splitCommands, type CommandGate, type GateMode, type GateResult } from './commands';
import type { KeyEventClass } from './keys';
import type { Key, Level } from './types';

/**
 * What to say when a key does not work, or works without doing anything. Learners bring habits from
 * other editors, mix up capital and small letters, and forget which mode they are in: the advice
 * names the key they need here. Pure: the screens pass in what they know, src/i18n writes the text.
 */

/** What a key from another editor does there. */
export type Deed = 'undo' | 'redo' | 'copy' | 'cut' | 'paste' | 'find' | 'delete' | 'lineStart' | 'lineEnd' | 'pageDown' | 'pageUp' | 'wordLeft' | 'wordRight';

/** Is the command usable in this level, taught before it, or taught later? */
export type Where = { at: 'here' } | { at: 'known' } | { at: 'later'; chapter: number };

export type KeyAdvice =
  | { kind: 'foreign'; press: string; deed: Deed; vim: Key; where: Where; insert: boolean }
  | { kind: 'arrow'; keys: readonly Key[]; mode: 'normal' | 'insert' | 'prompt' }
  /** Enter, Space or Backspace in Normal mode. */
  | { kind: 'moveKey'; key: Key; vim: Key }
  | { kind: 'typesNothing'; key: Key; insert: Key }
  | { kind: 'letterCase'; key: Key; needed: Key; caps: boolean }
  | { kind: 'number'; key: Key; where: Where }
  | { kind: 'visualUndo' }
  /** Undo in a level that has none: on move levels nothing has changed, and the first levels start over instead. */
  | { kind: 'noUndo'; press: string; moves: boolean }
  /** The key cannot follow what Vim is waiting with: `yp`. */
  | { kind: 'cannotFollow'; key: Key; waiting: string }
  /** Saving is a habit from other editors, or from Vim itself. `wq` is a level that does end with :wq. */
  | { kind: 'noSave'; press: string; ends: 'move' | 'edit' | 'wq'; insert: boolean; prompt: boolean }
  | { kind: 'noQuit'; press: string; prompt: boolean };

const FOREIGN: Record<Deed, readonly Key[]> = {
  undo: ['u'],
  redo: ['<C-r>'],
  copy: ['y', 'yy'],
  cut: ['d', 'dd'],
  paste: ['p'],
  find: ['/'],
  delete: ['x'],
  lineStart: ['0'],
  lineEnd: ['$'],
  pageDown: ['<C-d>'],
  pageUp: ['<C-u>'],
  wordLeft: ['b'],
  wordRight: ['w'],
};

/** Shortcuts with Ctrl (⌘ on a Mac), and keys of their own. */
const DEEDS: Record<string, Deed> = {
  'Ctrl-z': 'undo',
  'Ctrl-y': 'redo',
  'Ctrl-c': 'copy',
  'Ctrl-x': 'cut',
  'Ctrl-v': 'paste',
  'Ctrl-f': 'find',
  'Ctrl-ArrowLeft': 'wordLeft',
  'Ctrl-ArrowRight': 'wordRight',
  Delete: 'delete',
  Home: 'lineStart',
  End: 'lineEnd',
  PageDown: 'pageDown',
  PageUp: 'pageUp',
};

/** What has to come before some commands: a search before `n`, an `f` before `;`, a recording before `@a`. */
export type Needs = 'search' | 'find' | 'change' | 'copy' | 'macro' | 'mark' | 'played' | 'colon' | 'selection' | 'jump' | 'back' | 'changed' | 'typed';

/** The keys that bring what `n` and `;` need; a level may not have taught all of them yet. */
export const startersOf = (needs: Needs, allowed: readonly string[]): string[] =>
  (needs === 'search' ? ['*', '/', '?'] : needs === 'find' ? ['f', 't'] : []).filter((k) => allowed.includes(k));

export interface PressedKey {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** The name in DEEDS, and how to write it: "Ctrl-Z", "⌘-Z", "Delete". */
function named(e: PressedKey): { name: string; shown: string } {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return { name: e.altKey ? '' : e.key, shown: e.key };
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const shift = e.shiftKey ? 'Shift-' : '';
  return { name: shift && key === 'z' ? 'Ctrl-y' : `Ctrl-${shift}${key}`, shown: `${e.metaKey ? '⌘' : 'Ctrl'}-${shift}${key.length === 1 ? key.toUpperCase() : key}` };
}

/**
 * Shortcuts that move the cursor or select text in the browser's own editing. Vim would not know, so
 * they are stopped; the others (reload, new tab, zoom) stay with the browser.
 */
export function movesCaret(e: PressedKey, mac = false): boolean {
  if (!(e.ctrlKey || e.metaKey || e.altKey)) return false;
  // On a Mac, Ctrl with a letter edits text as in Emacs, and the browser's shortcuts use ⌘.
  if (mac && e.ctrlKey && !e.metaKey && /^[a-z]$/i.test(e.key)) return true;
  return /^(a|Arrow.*|Home|End|PageUp|PageDown|Backspace|Delete|Enter)$/i.test(e.key);
}

export interface AdviceContext {
  level: Pick<Level, 'kind' | 'allowed' | 'chapter'> & { requireWq?: boolean };
  mode: GateMode;
  /** The chapter that teaches a command, by its name in the allowed list. */
  chapterOf: (command: Key) => number | undefined;
}

function whereIs({ level, chapterOf }: AdviceContext, command: Key): Where | null {
  if (level.allowed.includes(command)) return { at: 'here' };
  const chapter = chapterOf(command === 'count' ? '1-9' : command);
  if (chapter === undefined) return null;
  return chapter > level.chapter ? { at: 'later', chapter } : { at: 'known' };
}

const endOf = (level: AdviceContext['level']) => (level.requireWq ? 'wq' : level.kind);
const atNormal = (m: GateMode) => m !== 'insert' && m !== 'prompt' && m !== 'confirm';

/** Keys that are no Vim commands in the game: arrows, Delete, Home, Ctrl-Z, Ctrl-S. */
export function adviseForeign(e: PressedKey, c: KeyEventClass, ctx: AdviceContext): KeyAdvice | null {
  const { level, mode } = ctx;
  if (c.kind === 'arrow') {
    return { kind: 'arrow', keys: ['h', 'j', 'k', 'l'].filter((k) => level.allowed.includes(k)), mode: atNormal(mode) ? 'normal' : mode === 'insert' ? 'insert' : 'prompt' };
  }
  // The : and / line has keys of its own.
  if (mode === 'prompt' || mode === 'confirm') return null;
  const { name, shown } = named(e);
  const insert = mode === 'insert';
  if (name === 'Ctrl-s') return { kind: 'noSave', press: shown, ends: endOf(level), insert, prompt: false };
  const deed = DEEDS[name];
  if (!deed) return null;
  const vim = FOREIGN[deed].find((k) => level.allowed.includes(k)) ?? FOREIGN[deed][0]!;
  const where = whereIs(ctx, vim);
  if (deed === 'undo' && where?.at !== 'here') return { kind: 'noUndo', press: shown, moves: level.kind === 'move' };
  return where && { kind: 'foreign', press: shown, deed, vim, where, insert };
}

const otherCase = (k: Key): Key | null => {
  if (!/^[a-z]$/i.test(k)) return null;
  return k === k.toLowerCase() ? k.toUpperCase() : k.toLowerCase();
};

/** Commands that start typing, in the order to suggest them. */
export const INSERT_KEYS: readonly Key[] = ['i', 'a', 'A', 'I', 'o', 'O'];
const MOVE_KEYS: Record<Key, Key> = { '<CR>': 'j', '<Space>': 'l', '<BS>': 'h' };

export interface RefusedKey {
  key: Key;
  result: Exclude<GateResult, { ok: true }>;
  gate: CommandGate;
  /** The start of a command that Vim was waiting to finish, before this key. */
  waiting: string;
  caps: boolean;
  /** The key refused just before this one, if any: two different letters look like typed text. */
  before: Key | null;
}

/** A key that Vim knows but this level does not take. Null: only the general message is left to say. */
export function adviseRefused({ key, result, gate, waiting, caps, before }: RefusedKey, ctx: AdviceContext): KeyAdvice | null {
  const { level, mode } = ctx;
  const { allowed } = level;
  if (result.reason !== 'notAllowed' && result.reason !== 'unknown') return null;
  if (mode === 'insert' || mode === 'prompt' || mode === 'confirm') return null;
  if (isVisual(mode) && key === 'u' && !waiting && allowed.includes('u')) return { kind: 'visualUndo' };
  const insert = level.kind === 'edit' && mode === 'normal' ? INSERT_KEYS.find((k) => allowed.includes(k)) : undefined;
  const typing = !!insert && !waiting && !caps && before !== null && before !== key && /^[a-z]$/i.test(before);
  const needed = otherCase(key);
  if (needed && !typing && gate.accepts(needed, mode)) return { kind: 'letterCase', key, needed, caps };
  if (key === 'u' && !waiting && !typing && !allowed.includes('u')) return { kind: 'noUndo', press: 'u', moves: level.kind === 'move' };
  if (key === 'Z' && !waiting) return { kind: 'noSave', press: 'ZZ', ends: endOf(level), insert: false, prompt: false };
  if (!waiting && MOVE_KEYS[key]) {
    if (key !== '<BS>' && insert) return { kind: 'typesNothing', key, insert };
    if (level.kind === 'move' && allowed.includes(MOVE_KEYS[key])) return { kind: 'moveKey', key, vim: MOVE_KEYS[key] };
  }
  if (/^[1-9]$/.test(key) && !typing && result.reason === 'notAllowed' && !allowed.includes('count')) {
    const where = whereIs(ctx, 'count');
    // Before numbers are taught, a digit in an edit level is most likely text.
    if (where && (level.kind === 'move' || where.at === 'known')) return { kind: 'number', key, where };
  }
  if (waiting && result.reason === 'unknown') return { kind: 'cannotFollow', key, waiting };
  return null;
}

/** `:` commands that save or leave. */
const LEAVE = ['w', 'q', 'wq', 'x', 'q!', 'wq!', 'qa', 'qa!', 'wqa'];
/** Could this text after a refused `:` still become one of them? */
export const startsLeaving = (text: string): boolean => text !== '' && LEAVE.some((w) => w.startsWith(text));

/** A `:` command that saves or leaves, where the level needs none. */
export function adviseLeaving(text: string, ctx: AdviceContext, prompt: boolean): KeyAdvice | null {
  if (!LEAVE.includes(text) || ctx.level.requireWq) return null;
  return text[0] === 'q' ? { kind: 'noQuit', press: `:${text}`, prompt } : { kind: 'noSave', press: `:${text}`, ends: endOf(ctx.level), insert: false, prompt };
}

export interface TypedPast {
  line: number;
  text: string;
}

/**
 * In Insert mode: a line that was right is being typed on, most likely because Esc was forgotten.
 * Pass what this returned last time, so the answer stays the same until the line is right again.
 */
export function typedPast(last: TypedPast | null, before: readonly string[], now: readonly string[], target: readonly string[]): TypedPast | null {
  if (now.length !== before.length) return null;
  if (last) return now[last.line] !== last.text && (now[last.line]?.length ?? 0) > last.text.length ? last : null;
  const line = now.findIndex((l, i) => l !== before[i] && before[i] === target[i] && l.length > before[i]!.length && before[i] !== '');
  // The lines have to stand where the target has them, or being the same is chance.
  return line < 0 || now.length !== target.length ? null : { line, text: target[line]! };
}

/** The letters of both texts that are left between their common start and their common end. */
function apart(a: string, b: string): number {
  const most = Math.min(a.length, b.length);
  let start = 0;
  while (start < most && a[start] === b[start]) start++;
  let end = 0;
  while (end < most - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  return a.length + b.length - 2 * (start + end);
}

/** Did this typing lead away from the target? Then it was most likely a mistake, and not half of the way. */
export const ledAway = (before: readonly string[], now: readonly string[], target: readonly string[]): boolean =>
  apart(now.join('\n'), target.join('\n')) > apart(before.join('\n'), target.join('\n'));

/** The kinds of selection the recommended path makes, by the key that starts them. */
export function selectionsOf(recommended: readonly Key[]): Set<Key> {
  return new Set(splitCommands(recommended).flatMap((u) => u.parts).filter((p) => p === 'v' || p === 'V' || p === '<C-v>'));
}

const SELECTS: Partial<Record<GateMode, Key>> = { visual: 'v', 'visual line': 'V', 'visual block': '<C-v>' };

/**
 * This key works on a selection of another kind than the level is about, like `y` after `vj` where whole lines
 * are wanted: the key that makes the right kind. `:`, `>` and `J` take whole lines from any selection.
 */
export function otherSelection(key: Key, mode: GateMode, recommended: readonly Key[]): Key | null {
  const used = SELECTS[mode];
  if (!used || !/^[dcyxsIA]$/.test(key)) return null;
  const wanted = selectionsOf(recommended);
  return wanted.size === 1 && !wanted.has(used) ? [...wanted][0]! : null;
}

/** `:s` without a range found nothing on the cursor's line, but the word stands on another one: the word. */
export function onOtherLines(command: string, lines: readonly string[], at: number): string | null {
  const word = /^s\/([\w ]+)\//.exec(command)?.[1];
  return word && !lines[at]!.includes(word) && lines.some((l) => l.includes(word)) ? word : null;
}

export interface NotFound {
  letter: Key;
  /** f and t look to the right, F and T to the left. */
  right: boolean;
  /** The command that looks the other way, when the letter is there. */
  turn: Key | null;
  /** The same letter in the other case, when that one is there. */
  other: Key | null;
}

/** `f`, `F`, `t` or `T` that found nothing: what was looked for, and where it is instead. */
export function notFound(command: Key, letter: Key, line: string, ch: number): NotFound | null {
  const right = command === 'f' || command === 't';
  const rest = right ? line.slice(ch + 1) : line.slice(0, ch);
  const wanted = letter === '<Space>' ? ' ' : letter;
  if (rest.includes(wanted)) return null;
  const behind = right ? line.slice(0, ch) : line.slice(ch + 1);
  const other = otherCase(letter);
  return { letter, right, turn: behind.includes(wanted) ? otherCase(command) : null, other: other && rest.includes(other) ? other : null };
}
