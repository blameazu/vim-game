import type { Key } from './types';

export type GateMode = 'normal' | 'insert' | 'prompt';

export type GateResult =
  | { ok: true }
  | { ok: false; reason: 'notAllowed'; command: string }
  | { ok: false; reason: 'unknown' }
  | { ok: false; reason: 'exNotAllowed'; command: string }
  | { ok: false; reason: 'insertKey' };

const OPERATORS = new Set(['d', 'c', 'y']);
const MOTION_SINGLE = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '^', '$', 'G', '{', '}', '%', ';', ',', 'n']);
const ACTIONS = new Set(['x', 'X', 'u', 'p', 'P', '.', 'i', 'a', 'A', 'I', 'o', 'O', 's', 'S', 'C', 'D', 'J', '~']);
const OBJECT_ALIASES: Record<string, string> = { ')': '(', b: '(', "'": "'", '"': '"', w: 'w', p: 'p', '(': '(' };

/** A command parsed from Normal-mode keys. `parts` are the names checked against the allowed list. */
export type NormalParse =
  | { status: 'pending'; parts: string[] }
  | { status: 'complete'; parts: string[] }
  | { status: 'invalid' };

const isChar = (k: Key) => k.length === 1 || k === '<Space>';

function parseMotionTail(keys: readonly Key[], i: number, parts: string[]): NormalParse {
  if (i >= keys.length) return { status: 'pending', parts };
  const k = keys[i]!;
  if (k === 'g') {
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, 'g'] };
    return keys[i + 1] === 'g' ? { status: 'complete', parts: [...parts, 'gg'] } : { status: 'invalid' };
  }
  if (k === 'f' || k === 'F' || k === 't' || k === 'T') {
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, k] };
    return isChar(keys[i + 1]!) ? { status: 'complete', parts: [...parts, k] } : { status: 'invalid' };
  }
  if (k === '/') return { status: 'complete', parts: [...parts, '/'] };
  if (MOTION_SINGLE.has(k)) return { status: 'complete', parts: [...parts, k] };
  return { status: 'invalid' };
}

/** Parse Normal-mode keys: [count] (action | motion | operator [count] (motion | text object | same operator)). */
export function parseNormal(keys: readonly Key[]): NormalParse {
  let i = 0;
  const parts: string[] = [];
  const readCount = () => {
    let digits = 0;
    while (i < keys.length && /^[0-9]$/.test(keys[i]!) && !(digits === 0 && keys[i] === '0')) {
      i++;
      digits++;
    }
    if (digits > 0) parts.push('count');
  };
  readCount();
  if (i >= keys.length) return { status: 'pending', parts };
  const k = keys[i]!;
  const counted = parts.length > 0;
  if (k === '<Esc>') return { status: 'complete', parts: ['<Esc>'] };
  if (OPERATORS.has(k)) {
    parts.push(k);
    i++;
    readCount();
    if (i >= keys.length) return { status: 'pending', parts };
    const n = keys[i]!;
    if (n === k) return { status: 'complete', parts: [...parts.filter((p) => p !== k), k + k] };
    if (n === 'i' || n === 'a') {
      if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, n] };
      const obj = OBJECT_ALIASES[keys[i + 1]!];
      return obj ? { status: 'complete', parts: [...parts, n + obj] } : { status: 'invalid' };
    }
    return parseMotionTail(keys, i, parts);
  }
  if (k === 'r') {
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, 'r'] };
    return isChar(keys[i + 1]!) ? { status: 'complete', parts: [...parts, 'r'] } : { status: 'invalid' };
  }
  if (k === ':') return counted ? { status: 'invalid' } : { status: 'complete', parts: [':'] };
  if (ACTIONS.has(k)) return { status: 'complete', parts: [...parts, k] };
  if (k === '%' && counted) return { status: 'invalid' };
  return parseMotionTail(keys, i, parts);
}

/**
 * Decides whether a key may reach the editor, based on the level's allowed commands
 * and the editor's current mode. Pure: the editor tells it the mode.
 */
export class CommandGate {
  private readonly allowed: Set<string>;
  private readonly exCommands: string[];
  private pending: Key[] = [];

  constructor(allowed: readonly string[]) {
    this.allowed = new Set(allowed);
    this.exCommands = allowed.filter((a) => a.startsWith(':')).map((a) => a.slice(1));
  }

  private isAllowed(part: string): boolean {
    if (part === '<Esc>' || part === 'g') return part === '<Esc>' || this.allowed.has('gg');
    if (part === ':') return this.exCommands.length > 0;
    return this.allowed.has(part);
  }

  /**
   * @param vimIdle true when Vim has no command in progress (keeps the gate in sync).
   * @param promptText the text in the `:` prompt, for checking Ex commands on Enter.
   */
  feed(key: Key, mode: GateMode, vimIdle = true, prompt?: { kind: ':' | '/'; text: string }): GateResult {
    if (mode === 'insert') {
      this.pending = [];
      if (isChar(key) || key === '<BS>' || key === '<CR>' || key === '<Esc>') return { ok: true };
      return { ok: false, reason: 'insertKey' };
    }
    if (mode === 'prompt') {
      this.pending = [];
      if (key === '<CR>' && prompt?.kind === ':') {
        const cmd = prompt.text.trim();
        return this.exCommands.includes(cmd) ? { ok: true } : { ok: false, reason: 'exNotAllowed', command: ':' + cmd };
      }
      if (isChar(key) || key === '<BS>' || key === '<CR>' || key === '<Esc>') return { ok: true };
      return { ok: false, reason: 'insertKey' };
    }
    if (vimIdle) this.pending = [];
    if (key === '<Esc>') {
      this.pending = [];
      return { ok: true };
    }
    const next = [...this.pending, key];
    const r = parseNormal(next);
    if (r.status === 'invalid') return { ok: false, reason: 'unknown' };
    // A lone operator may still become a doubled one (d -> dd), so it can wait.
    // Likewise c + i may still become ciw.
    const waitsForDouble = (p: string) =>
      r.status === 'pending' &&
      ((OPERATORS.has(p) && this.allowed.has(p + p)) ||
        ((p === 'i' || p === 'a') && [...this.allowed].some((a) => a.length === 2 && a[0] === p)));
    const bad = r.parts.find((p) => !this.isAllowed(p) && !waitsForDouble(p));
    if (bad) return { ok: false, reason: 'notAllowed', command: bad === 'count' ? key : bad };
    this.pending = r.status === 'complete' ? [] : next;
    return { ok: true };
  }

  reset(): void {
    this.pending = [];
  }
}

export interface CommandUse {
  /** Names as in the allowed list: "w", "count", "c", "t", "dd", "iw", ":", "/". */
  parts: string[];
  from: number;
  to: number;
}

const INSERT_ENTRY = new Set(['i', 'a', 'A', 'I', 'o', 'O', 's', 'S', 'C']);

/**
 * Split keys into the Normal-mode commands they form. Text typed in Insert mode
 * or in the : and / prompt is not a command and is skipped.
 */
export function splitCommands(keys: readonly Key[]): CommandUse[] {
  const out: CommandUse[] = [];
  let mode: GateMode = 'normal';
  let pending: Key[] = [];
  let start = 0;
  keys.forEach((k, i) => {
    if (mode !== 'normal') {
      if (k === '<Esc>' || (mode === 'prompt' && k === '<CR>')) mode = 'normal';
      return;
    }
    if (pending.length === 0) start = i;
    pending = [...pending, k];
    const r = parseNormal(pending);
    if (r.status === 'pending') return;
    pending = [];
    if (r.status === 'invalid' || r.parts[0] === '<Esc>') return;
    out.push({ parts: r.parts, from: start, to: i + 1 });
    const last = r.parts.at(-1)!;
    if (last === ':' || last === '/') mode = 'prompt';
    else if (INSERT_ENTRY.has(last) || (r.parts.includes('c') && last !== 'cc')) mode = 'insert';
  });
  return out;
}

const STEPS = new Set(['h', 'j', 'k', 'l']);

/**
 * Commands the better keys use that the player's keys do not, in the order they
 * appear. Single steps (h j k l) come last: they are rarely the missing idea.
 */
export function missedCommands(player: readonly Key[], better: readonly Key[], max = 2): string[] {
  const used = new Set(splitCommands(player).flatMap((c) => c.parts));
  const missed: string[] = [];
  for (const c of splitCommands(better)) for (const p of c.parts) if (!used.has(p) && !missed.includes(p)) missed.push(p);
  // h j k l only matter when nothing better was missed.
  const real = missed.filter((p) => !STEPS.has(p));
  return (real.length ? real : missed).slice(0, max);
}
