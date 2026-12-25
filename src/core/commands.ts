import { lineCommand } from './lineCommand';
import type { Key, PlayRecord } from './types';

export type GateMode = 'normal' | 'insert' | 'prompt' | 'confirm' | 'visual' | 'visual line' | 'visual block';

export const isVisual = (m: string | undefined) => m === 'visual' || m === 'visual line' || m === 'visual block';
/** How parseNormal should read keys in a mode: not Visual, Visual, or Visual block (where I and A type). */
export type VisualKind = boolean | 'block';
export const visualKind = (m: string): VisualKind => (m === 'visual block' ? 'block' : isVisual(m));

export type GateResult =
  | { ok: true }
  | { ok: false; reason: 'notAllowed'; command: string }
  | { ok: false; reason: 'unknown' }
  | { ok: false; reason: 'exNotAllowed'; command: string }
  | { ok: false; reason: 'insertKey' }
  | { ok: false; reason: 'confirmKey' };

const OPERATORS = new Set(['d', 'c', 'y', '>', '<', '=', 'gu', 'gU', 'g~']);
/** The doubled (whole line) form of an operator: dd, >>, guu, gUU, g~~. */
const doubled = (op: string) => (op.length === 2 ? op + op[1] : op + op);
const MOTION_SINGLE = new Set(['h', 'j', 'k', 'l', 'w', 'b', 'e', 'W', 'B', 'E', '0', '^', '$', 'G', '{', '}', '%', ';', ',', 'n', 'N', '*', '#', '_', '+', '-', '|']);
const ACTIONS = new Set(['x', 'X', 'u', 'p', 'P', '.', 'i', 'a', 'A', 'I', 'o', 'O', 's', 'S', 'C', 'D', 'J', '~', 'v', 'V', 'Y', '<C-r>', '<C-a>', '<C-x>', '<C-v>', '<C-o>', '<C-i>']);
/** Half-screen moves. A count would change the scroll size for good in Vim, so none is taken. */
const SCROLLS = new Set(['<C-d>', '<C-u>']);
/** Keys that act on a Visual selection at once (no motion after them). */
const VISUAL_ACTIONS = new Set(['d', 'c', 'y', 'x', 's', 'X', 'D', 'C', 'S', 'Y', 'J', '~', 'u', 'U', '>', '<', '=', 'p', 'P', 'o', 'O', 'v', 'V', '<C-v>']);
/** Keys that type on every line of a Visual block. */
const BLOCK_INSERT = new Set(['I', 'A']);
/** Case keys in Visual mode, named as the Normal operators that do the same. */
const VISUAL_CASE: Record<string, string> = { u: 'gu', U: 'gU', '~': 'g~' };
/** Visual keys that start typing. */
export const VISUAL_TO_INSERT = new Set(['c', 's', 'C', 'S']);
const OBJECT_ALIASES: Record<string, string> = { '`': '`', ')': '(', b: '(', "'": "'", '"': '"', w: 'w', p: 'p', s: 's', t: 't', '(': '(', '{': '{', '}': '{', B: '{', '[': '[', ']': '[', '<': '<', '>': '<' };

/** What `:` starts with on a selection: the lines from its first to its last. */
export const SELECTED = "'<,'>";
/** `:s` with the c flag asks before each replacement. */
const ASKS = '///c';
const ASKING = /^%?s(?:ubstitute)?\/(?:\\.|[^\\/])*\/(?:\\.|[^\\/])*\/[a-z]*c[a-z]*$/;

/** The names of every command that src/core/lineCommand.ts reads and that has no name of its own, after one of them. */
export const BY_NUMBER = ':2,5d';
/** With the c flag: no level takes it, since the answers `a` and `y` are commands of the long tasks (see afterConfirm). */
export const BY_NUMBER_ASKING = ':2,5s' + ASKS;

/**
 * The allowed-list name of a `:` command: `s/a/b/` and `s/a/b/g` are `:s`,
 * `%s/a/b/` is `:%s`, `%s/a/b/gc` is `:%s///c`, and `'<,'>s/a/b/` is `:'<,'>s`.
 * Lines by their numbers (`2,5m0`, `.,+2s/a/b/`, `12`) are `:2,5d`, whatever is done with them.
 * Anything else is itself (`wq` is `:wq`).
 */
export function exName(text: string): string {
  const t = text.trim();
  if (new RegExp(`^${SELECTED}(s(ubstitute)?/|sort\\b|%|$)`).test(t)) return ':' + SELECTED + exName(t.slice(SELECTED.length)).slice(1);
  if (ASKING.test(t)) return (t[0] === '%' ? ':%s' : ':s') + ASKS;
  if (/^%s(ubstitute)?\//.test(t)) return ':%s';
  if (/^s(ubstitute)?\//.test(t)) return ':s';
  if (/^g(lobal)?!?\//.test(t)) return ':g';
  if (/^(%|\d+,\d+)?norm(al)?!?\s/.test(t)) return ':norm';
  if (/^%?sort\b/.test(t)) return ':sort';
  if (/^v(global)?\//.test(t)) return ':v';
  const lines = lineCommand(t);
  if (lines) return lines.verb === 's' && ASKING.test('s' + lines.rest) ? BY_NUMBER_ASKING : BY_NUMBER;
  return ':' + t;
}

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
    if (keys[i + 1] === 'n') return { status: 'complete', parts: [...parts, 'gn'] };
    if (keys[i + 1] === 'e' || keys[i + 1] === 'E') return { status: 'complete', parts: [...parts, 'g' + keys[i + 1]] };
    return keys[i + 1] === 'g' ? { status: 'complete', parts: [...parts, 'gg'] } : { status: 'invalid' };
  }
  if (k === 'f' || k === 'F' || k === 't' || k === 'T') {
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, k] };
    return isChar(keys[i + 1]!) ? { status: 'complete', parts: [...parts, k] } : { status: 'invalid' };
  }
  if (k === '/' || k === '?') return { status: 'complete', parts: [...parts, k] };
  if (k === "'" || k === '`') {
    // A jump to a mark: 'a goes to the line of mark a, `a to its exact place.
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, k] };
    return isMark(keys[i + 1]!) ? { status: 'complete', parts: [...parts, k] } : { status: 'invalid' };
  }
  if (MOTION_SINGLE.has(k)) return { status: 'complete', parts: [...parts, k] };
  return { status: 'invalid' };
}

/** After Ctrl-r in Insert mode the next key names what to paste. The whole command is called `<C-r>0`. */
const PASTE = '<C-r>';
const PASTE_REGISTER = /^[a-z0-9"+]$/;
/** Ctrl-u in Insert mode, named apart from the Normal-mode key that moves half a screen. */
const UNTYPE = 'i<C-u>';

const isRegister = (k: Key) => /^[a-z]$/.test(k);
const isMark = (k: Key) => /^[a-z]$/.test(k);
/** Registers a command can name with ": a-z, and 0 (the last yank). */
const isNamedRegister = (k: Key) => /^[a-z0-9]$/.test(k);
/** The clipboard, a register of its own in the allowed list: `"+p`. */
const CLIPBOARD = '"+';

/**
 * Parse Normal-mode keys: [count] (action | motion | operator [count] (motion | text object | same operator)).
 * While a macro is being recorded, a lone `q` stops it; otherwise `q` needs a register (`qa`).
 */
export function parseNormal(keys: readonly Key[], recording = false, visual: VisualKind = false): NormalParse {
  // Esc gives up a half-typed command: 2<Esc>, d<Esc>, f<Esc>.
  if (keys.at(-1) === '<Esc>') return { status: 'complete', parts: ['<Esc>'] };
  let i = 0;
  const parts: string[] = [];
  // A register first: "a yy, "0p.
  if (keys[0] === '"') {
    if (keys.length < 2) return { status: 'pending', parts: ['"'] };
    if (keys[1] !== '+' && !isNamedRegister(keys[1]!)) return { status: 'invalid' };
    parts.push(keys[1] === '+' ? CLIPBOARD : '"');
    i = 2;
  }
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
  let k = keys[i]!;
  const counted = parts.includes('count');
  // g starts gg (a motion) or gu / gU (operators).
  if (k === 'g' && !visual) {
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, 'g'] };
    const n = keys[i + 1]!;
    if (n === 'u' || n === 'U' || n === '~') {
      k = 'g' + n;
      i++;
    } else if (n === 'v') {
      // gv selects the last selection again.
      return { status: 'complete', parts: [...parts, 'gv'] };
    } else if (n === 'd') {
      // gd goes to the declaration of the word under the cursor.
      return { status: 'complete', parts: [...parts, 'gd'] };
    } else if (n === ';' || n === 'i') {
      // g; goes to the last change, gi types on where typing ended.
      return { status: 'complete', parts: [...parts, 'g' + n] };
    }
  }
  if (SCROLLS.has(k)) return parts.length ? { status: 'invalid' } : { status: 'complete', parts: [k] };
  if (visual) {
    // In Visual mode motions and text objects grow the selection; d c y act on it at once.
    if (k === 'i' || k === 'a') {
      if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, k] };
      const obj = OBJECT_ALIASES[keys[i + 1]!];
      return obj ? { status: 'complete', parts: [...parts, k + obj] } : { status: 'invalid' };
    }
    if (k === 'r') {
      if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, 'r'] };
      return isChar(keys[i + 1]!) ? { status: 'complete', parts: [...parts, 'r'] } : { status: 'invalid' };
    }
    if (visual === 'block' && BLOCK_INSERT.has(k)) return { status: 'complete', parts: [...parts, k] };
    // u U ~ change case here: name them like the operators they match, not undo.
    if (VISUAL_ACTIONS.has(k)) return { status: 'complete', parts: [...parts, VISUAL_CASE[k] ?? k] };
    if (k === ':') return counted || parts.some((p) => p[0] === '"') ? { status: 'invalid' } : { status: 'complete', parts: [':'] };
    return parseMotionTail(keys, i, parts);
  }
  if (OPERATORS.has(k)) {
    parts.push(k);
    i++;
    readCount();
    if (i >= keys.length) return { status: 'pending', parts };
    const n = keys[i]!;
    // The doubled form: dd, >>, guu (also gugu), gUU (also gUgU).
    const whole = k.length === 2 ? n === k[1] || (n === 'g' && keys[i + 1] === k[1]) : n === k;
    if (k.length === 2 && n === 'g' && i + 1 >= keys.length) return { status: 'pending', parts };
    if (whole) return { status: 'complete', parts: [...parts.filter((p) => p !== k), doubled(k)] };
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
  if (k === ':') return counted || parts.some((p) => p[0] === '"') ? { status: 'invalid' } : { status: 'complete', parts: [':'] };
  if (k === 'm') {
    if (counted) return { status: 'invalid' };
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, 'm'] };
    return isMark(keys[i + 1]!) ? { status: 'complete', parts: [...parts, 'm'] } : { status: 'invalid' };
  }
  if (k === 'q') {
    if (counted) return { status: 'invalid' };
    if (recording) return { status: 'complete', parts: ['q'] };
    if (i + 1 >= keys.length) return { status: 'pending', parts: ['q'] };
    return isRegister(keys[i + 1]!) ? { status: 'complete', parts: ['q'] } : { status: 'invalid' };
  }
  if (k === '@') {
    if (i + 1 >= keys.length) return { status: 'pending', parts: [...parts, '@'] };
    const n = keys[i + 1]!;
    if (n === '@') return { status: 'complete', parts: [...parts, '@@'] };
    if (n === ':') return { status: 'complete', parts: [...parts, '@:'] };
    return isRegister(n) ? { status: 'complete', parts: [...parts, '@'] } : { status: 'invalid' };
  }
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
  /** A macro is being recorded (`qa` ... `q`). */
  private recording = false;
  /** Ctrl-r was pressed in Insert mode, and Vim waits for a register. */
  private pasting = false;

  constructor(allowed: readonly string[]) {
    this.allowed = new Set(allowed);
    this.exCommands = allowed.filter((a) => a.startsWith(':')).map((a) => a.slice(1));
  }

  /** Keys of a command that is not finished yet, like `2d` (what Vim's showcmd shows). */
  get waiting(): string {
    return this.pasting ? PASTE : this.pending.join('');
  }

  private isAllowed(part: string, visual: boolean): boolean {
    if (part === '<Esc>') return true;
    if (part === 'g') return ['gg', 'gu', 'gU', 'guu', 'gUU', 'gn', 'ge', 'gE', 'gv', 'gd', 'g;', 'gi', 'g~', 'g~~'].some((a) => this.allowed.has(a));
    if (part === ':') return this.exCommands.some((c) => c.startsWith(SELECTED) === visual);
    return this.allowed.has(part);
  }

  /**
   * @param vimIdle true when Vim has no command in progress (keeps the gate in sync).
   * @param promptText the text in the `:` prompt, for checking Ex commands on Enter.
   */
  feed(key: Key, mode: GateMode, vimIdle = true, prompt?: { kind: ':' | '/'; text: string }): GateResult {
    if (mode === 'insert') {
      this.pending = [];
      if (this.pasting) {
        // Esc only gives up the Ctrl-r; typing goes on.
        const ok = key === '<Esc>' || (PASTE_REGISTER.test(key) && this.allowed.has(PASTE + key));
        if (ok) this.pasting = false;
        return ok ? { ok } : { ok, reason: 'notAllowed', command: PASTE + key };
      }
      if (key === PASTE && [...this.allowed].some((a) => a.startsWith(PASTE) && a !== PASTE)) {
        this.pasting = true;
        return { ok: true };
      }
      if (key === '<C-u>' && this.allowed.has(UNTYPE)) return { ok: true };
      if (isChar(key) || key === '<BS>' || key === '<CR>' || key === '<Esc>') return { ok: true };
      return { ok: false, reason: 'insertKey' };
    }
    this.pasting = false;
    if (mode === 'confirm') {
      this.pending = [];
      return afterConfirm(key) ? { ok: true } : { ok: false, reason: 'confirmKey' };
    }
    if (mode === 'prompt') {
      this.pending = [];
      if (key === '<CR>' && prompt?.kind === ':') {
        const name = exName(prompt.text);
        return this.allowed.has(name) ? { ok: true } : { ok: false, reason: 'exNotAllowed', command: ':' + prompt.text.trim() };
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
    const r = parseNormal(next, this.recording, visualKind(mode));
    if (r.status === 'invalid') return { ok: false, reason: 'unknown' };
    // A lone operator may still become a doubled one (d -> dd), so it can wait.
    // Likewise c + i may still become ciw, @ may become @@ or @:, and " may become "+.
    const waitsForDouble = (p: string) =>
      r.status === 'pending' &&
      ((OPERATORS.has(p) && this.allowed.has(doubled(p))) ||
        (p === '"' && next.length === 1 && this.allowed.has(CLIPBOARD)) ||
        (p === '@' && (this.allowed.has('@@') || this.allowed.has('@:'))) ||
        ((p === 'i' || p === 'a') && [...this.allowed].some((a) => a.length === 2 && a[0] === p)));
    const bad = r.parts.find((p) => !this.isAllowed(p, isVisual(mode)) && !waitsForDouble(p));
    // Name what was pressed: a count digit, or u / U / ~ in Visual mode.
    if (bad) return { ok: false, reason: 'notAllowed', command: bad === 'count' || (isVisual(mode) && VISUAL_CASE[key] === bad) ? key : bad };
    this.pending = r.status === 'complete' ? [] : next;
    if (r.status === 'complete' && r.parts.at(-1) === 'q') this.recording = !this.recording;
    return { ok: true };
  }

  /** Would this key be taken now, instead of the one that was refused? Changes nothing. */
  accepts(key: Key, mode: GateMode): boolean {
    const copy = new CommandGate([...this.allowed]);
    copy.pending = [...this.pending];
    copy.recording = this.recording;
    return copy.feed(key, mode, false).ok;
  }
}

export interface CommandUse {
  /** Names as in the allowed list: "w", "count", "c", "t", "dd", "iw", ":s", ":wq", "/". A `:` left open is ":". */
  parts: string[];
  from: number;
  to: number;
}

const INSERT_ENTRY = new Set(['i', 'a', 'A', 'I', 'o', 'O', 's', 'S', 'C', 'cc', 'gi']);

/**
 * The mode once a `:` or `/` prompt closes. `ran` is true for <CR>, false when it was given up.
 * `c/word<CR>` starts typing, and a search in Visual mode keeps the selection. A `:` command,
 * named as exName does, ends it, and may ask before each replacement.
 */
export function modeAfterPrompt(before: GateMode, parts: readonly string[], ran: boolean): GateMode {
  const ex = parts.at(-1)!;
  if (ex.startsWith(':')) return ran && ex.endsWith(ASKS) ? 'confirm' : 'normal';
  if (isVisual(before)) return before;
  return ran && parts.includes('c') ? 'insert' : 'normal';
}

/**
 * The mode after an answer to `replace with ... (y/n/a/q/l)?`, or null for any other key. From the
 * keys alone nobody knows which match is the last one, so y and n always count as going on. Levels
 * with the c flag therefore teach no `a` and `y`, which would be read as answers (levels.test.ts).
 */
export function afterConfirm(key: Key): GateMode | null {
  if (key === 'y' || key === 'n') return 'confirm';
  return ['a', 'q', 'l', '<Esc>'].includes(key) ? 'normal' : null;
}

/**
 * The mode after a complete command (from parseNormal) in a mode. A prompt ends as modeAfterPrompt says, Insert on <Esc>.
 * `lastVisual` is the Visual mode used last, which gv goes back to.
 */
export function modeAfter(mode: GateMode, parts: readonly string[], lastVisual: GateMode = 'visual'): GateMode {
  const last = parts.at(-1)!;
  if (isVisual(mode)) {
    if (last === '<Esc>') return 'normal';
    if (last === 'v') return mode === 'visual' ? 'normal' : 'visual';
    if (last === 'V') return mode === 'visual line' ? 'normal' : 'visual line';
    if (last === '<C-v>') return mode === 'visual block' ? 'normal' : 'visual block';
    if (mode === 'visual block' && BLOCK_INSERT.has(last)) return 'insert';
    if (VISUAL_TO_INSERT.has(last)) return 'insert';
    if (last === 'o' || last === 'O') return mode;
    if (last === ':' || last === '/' || last === '?') return 'prompt';
    if (VISUAL_ACTIONS.has(last) || last === 'r' || last === 'gu' || last === 'gU' || last === 'g~') return 'normal';
    return mode;
  }
  if (last === '<Esc>') return 'normal';
  if (last === ':' || last === '/' || last === '?') return 'prompt';
  if (last === 'gv') return lastVisual;
  if (last === 'v') return 'visual';
  // gn on its own selects the next match.
  if (last === 'gn' && parts.length === 1) return 'visual';
  if (last === 'V') return 'visual line';
  if (last === '<C-v>') return 'visual block';
  if (INSERT_ENTRY.has(last) || (parts.includes('c') && last !== 'cc')) return 'insert';
  return 'normal';
}

/**
 * Split keys into the commands they form. Text typed in Insert mode or in the : and /
 * prompt is not a command and is skipped; Ctrl-r with a register in Insert mode is one.
 */
export function splitCommands(keys: readonly Key[]): CommandUse[] {
  const out: CommandUse[] = [];
  let mode: GateMode = 'normal';
  let pending: Key[] = [];
  let start = 0;
  // The text in an open prompt, and what it goes back to.
  let promptText = '';
  let before: GateMode = 'normal';
  let recording = false;
  let lastVisual: GateMode = 'visual';
  keys.forEach((k, i) => {
    if (mode === 'insert') {
      if (keys[i - 1] === PASTE && start === i - 1) {
        if (PASTE_REGISTER.test(k)) out.push({ parts: [PASTE + k], from: start, to: i + 1 });
      } else if (k === PASTE) start = i;
      else if (k === '<C-u>') out.push({ parts: [UNTYPE], from: i, to: i + 1 });
      else if (k === '<Esc>') mode = 'normal';
      return;
    }
    if (mode === 'confirm') {
      const next = afterConfirm(k);
      mode = next ?? 'normal';
      if (next) {
        out.at(-1)!.to = i + 1;
        return;
      }
    }
    if (mode === 'prompt') {
      const use = out.at(-1)!;
      const ran = k === '<CR>';
      if (ran && use.parts.at(-1) === ':') {
        // Name the `:` command by what was typed: `:s/a/b/` is ":s".
        use.parts = [...use.parts.slice(0, -1), exName(promptText)];
        use.to = i + 1;
      }
      // Backspace on an empty prompt closes it, like Esc.
      if (ran || k === '<Esc>' || (k === '<BS>' && promptText === '')) mode = modeAfterPrompt(before, use.parts, ran);
      else if (k === '<BS>') promptText = promptText.slice(0, -1);
      else promptText += k === '<Space>' ? ' ' : k;
      return;
    }
    if (pending.length === 0) start = i;
    pending = [...pending, k];
    const r = parseNormal(pending, recording, visualKind(mode));
    if (r.status === 'pending') return;
    pending = [];
    if (r.status === 'invalid') return;
    before = mode;
    mode = modeAfter(mode, r.parts, lastVisual);
    if (isVisual(mode)) lastVisual = mode;
    if (r.parts[0] === '<Esc>') return;
    out.push({ parts: r.parts, from: start, to: i + 1 });
    const last = r.parts.at(-1)!;
    if (last === 'q') recording = !recording;
    if (mode === 'prompt') promptText = last === ':' && isVisual(before) ? SELECTED : '';
  });
  return out;
}

const STEPS = new Set(['h', 'j', 'k', 'l']);

const usedIn = new WeakMap<PlayRecord['keys'], ReadonlySet<string>>();
/** The commands used in a stored play. Kept: home asks several times about up to a thousand plays that never change. */
export function commandsUsed(r: PlayRecord): ReadonlySet<string> {
  let used = usedIn.get(r.keys);
  if (!used) usedIn.set(r.keys, (used = new Set(splitCommands(r.keys.map((k) => k.key)).flatMap((c) => c.parts))));
  return used;
}

/**
 * Commands the better keys use that the player's keys do not, in the order they
 * appear. Single steps (h j k l) come last: they are rarely the missing idea.
 */
export function missedCommands(player: readonly Key[] | ReadonlySet<string>, better: readonly Key[], max = 2): string[] {
  const used = player instanceof Set ? (player as ReadonlySet<string>) : new Set(splitCommands(player as readonly Key[]).flatMap((c) => c.parts));
  const missed: string[] = [];
  for (const c of splitCommands(better)) for (const p of c.parts) if (!used.has(p) && !missed.includes(p)) missed.push(p);
  // h j k l only matter when nothing better was missed.
  const real = missed.filter((p) => !STEPS.has(p));
  return (real.length ? real : missed).slice(0, max);
}
