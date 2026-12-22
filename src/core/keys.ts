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
  | { kind: 'key'; key: Key }
  | { kind: 'ignore' } // lone modifiers etc.: pass through, not counted
  | { kind: 'ime' }
  | { kind: 'arrow' }
  | { kind: 'restart' }
  | { kind: 'hint' }
  | { kind: 'modified' } // Ctrl/Alt/Meta combos
  | { kind: 'other'; name: string };

export interface KeyEventLike {
  key: string;
  keyCode?: number;
  isComposing?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'OS']);

const IS_MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

/** Classify a keyboard event for the game. Pure: works on plain objects in tests. */
export function classifyKeyEvent(e: KeyEventLike, mac = IS_MAC): KeyEventClass {
  if (e.isComposing || e.key === 'Process' || e.keyCode === 229) return { kind: 'ime' };
  if (MODIFIER_KEYS.has(e.key)) return { kind: 'ignore' };
  if (e.key === 'F2') return { kind: 'restart' };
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
