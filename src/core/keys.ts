import type { Key } from './types';

/** Split a key string like "jw$<Esc>" into keys: ["j", "w", "$", "<Esc>"]. */
export function parseKeys(s: string): Key[] {
  const out: Key[] = [];
  let i = 0;
  while (i < s.length) {
    // Named keys start with a capital (<Esc>, <CR>, <Space>, <F4>); a lone < or << is the shift operator.
    const named = /^<[A-Z][A-Za-z0-9-]*>/.exec(s.slice(i));
    if (named) {
      out.push(named[0]);
      i += named[0].length;
      continue;
    }
    out.push(s[i]!);
    i++;
  }
  return out;
}

export type KeyEventClass =
  | { kind: 'key'; key: Key; byCode?: true } // byCode: read from the physical key, the event itself holds no usable letter
  | { kind: 'ignore' } // lone modifiers etc.: pass through, not counted
  | { kind: 'ime' }
  | { kind: 'arrow' }
  | { kind: 'restart' }
  | { kind: 'hint' }
  | { kind: 'ctrl'; key: Key; byCode?: true } // a Ctrl command the game teaches (stage 35)
  | { kind: 'modified' } // other Ctrl/Alt/Meta combos
  | { kind: 'other'; name: string };

export interface KeyEventLike {
  key: string;
  /** The physical key ('KeyJ'). */
  code?: string;
  keyCode?: number;
  isComposing?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'OS']);

export const IS_MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

/**
 * Vim's Ctrl commands the game teaches. A page can catch all of these in an ordinary tab
 * (checked with real key presses in Chromium). Ctrl-W, Ctrl-N and Ctrl-T never reach a
 * page outside full screen, so they are not here (Ctrl-W has its own page: src/ui/WindowsScreen.tsx).
 */
export const CTRL_KEYS: readonly Key[] = ['<C-r>', '<C-d>', '<C-u>', '<C-a>', '<C-x>', '<C-v>', '<C-o>', '<C-i>'];

/** What the symbol keys type on a US keyboard, plain and with Shift. */
const US_SYMBOLS: Record<string, string> = {
  Backquote: '`~', Digit1: '1!', Digit2: '2@', Digit3: '3#', Digit4: '4$', Digit5: '5%', Digit6: '6^', Digit7: '7&', Digit8: '8*', Digit9: '9(', Digit0: '0)', Minus: '-_', Equal: '=+',
  BracketLeft: '[{', BracketRight: ']}', Backslash: '\\|', Semicolon: ';:', Quote: `'"`, Comma: ',<', Period: '.>', Slash: '/?',
};

/** The `key` a US keyboard would give for a physical key, or null for keys that type nothing. */
function usKey(code: string, shift: boolean): string | null {
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  if (letter) return shift ? letter : letter.toLowerCase();
  if (US_SYMBOLS[code]) return US_SYMBOLS[code][shift ? 1 : 0]!;
  if (/^(Enter|Escape|Backspace|Tab)$/.test(code)) return code;
  return code === 'Space' ? ' ' : null;
}

/** Letters of other alphabets, Bopomofo tones and full-width or CJK punctuation. Not é, ä or §: those keyboards have Latin letters. */
const OTHER_SCRIPT = /^(?:(?=[\u0370-\uffff])\p{L}|[\u3000-\u303f\uff01-\uff5e\u02c7\u02ca\u02cb\u02d9])$/u;

/** Classify a keyboard event for the game. Pure: works on plain objects in tests. */
export function classifyKeyEvent(e: KeyEventLike, mac = IS_MAC): KeyEventClass {
  // An input method or a Cyrillic (Greek, Hebrew...) keyboard: go by the physical key, as on a US keyboard.
  const ime = e.isComposing || e.key === 'Process' || e.keyCode === 229;
  if ((ime && !MODIFIER_KEYS.has(e.key)) || OTHER_SCRIPT.test(e.key)) {
    const key = usKey(e.code ?? '', !!e.shiftKey);
    if (key) {
      const c = classifyKeyEvent({ key, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, shiftKey: e.shiftKey }, mac);
      return c.kind === 'key' || c.kind === 'ctrl' ? { ...c, byCode: true } : c;
    }
    if (ime) return { kind: 'ime' };
  }
  if (MODIFIER_KEYS.has(e.key)) return { kind: 'ignore' };
  if (e.key === 'F2') return { kind: 'restart' };
  if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
    // Lower case even with Caps Lock on: Ctrl-R and Ctrl-r are the same key.
    const key = `<C-${e.key.toLowerCase()}>`;
    if (CTRL_KEYS.includes(key)) return { kind: 'ctrl', key };
  }
  // On a Mac many keyboards need Option for symbols such as { [ | @ (codemirror-vim reads them the same way).
  const optionSymbol = mac && !!e.altKey && !e.ctrlKey && !e.metaKey && /^[!-/:-@[-`{-~]$/.test(e.key);
  if ((e.ctrlKey || e.metaKey || e.altKey) && !optionSymbol) return { kind: 'modified' };
  if (e.key.startsWith('Arrow')) return { kind: 'arrow' };
  if (e.key === 'Escape') return { kind: 'key', key: '<Esc>' };
  if (e.key === 'Enter') return { kind: 'key', key: '<CR>' };
  if (e.key === 'Backspace') return { kind: 'key', key: '<BS>' };
  if (e.key === 'F4') return { kind: 'hint' };
  if (e.key.length === 1) return { kind: 'key', key: e.key === ' ' ? '<Space>' : e.key };
  return { kind: 'other', name: e.key };
}

/**
 * classifyKeyEvent inside a level. Tab and Ctrl-i are one key in Vim, so where a level has <C-i>, Tab in Normal mode
 * is <C-i>. Everywhere else Tab is not a key of the game.
 */
export function classifyInLevel(e: KeyEventLike, allowed: readonly string[], mode: string): KeyEventClass {
  const c = classifyKeyEvent(e);
  // While an input method composes, Tab belongs to it.
  return c.kind === 'other' && c.name === 'Tab' && !e.isComposing && e.keyCode !== 229 && !e.shiftKey && mode === 'normal' && allowed.includes('<C-i>') ? { kind: 'ctrl', key: '<C-i>' } : c;
}
