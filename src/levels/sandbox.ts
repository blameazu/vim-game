import type { EditLevel, Localized } from '../core/types';

/**
 * Free practice: sample text, the commands the player has learned, and no
 * goal. Nothing is scored or saved.
 */
export const SANDBOX_PREFIX = 'sandbox-';

export const SANDBOX_TEXTS: readonly (readonly string[])[] = [
  [
    '# Notes for the trip',
    '- pack the charger, the map and a jacket',
    '- book the train (leaves at 9:15)',
    '',
    'function greet(name) {',
    '  const message = "Hello, " + name + "!";',
    '  console.log(message);',
    '  return message;',
    '}',
    '',
    'The quick brown fox jumps over the lazy dog.',
  ],
  [
    'settings = {',
    '    "width": 800,',
    '    "height": 600,',
    '    "title": "My game",',
    '}',
    '',
    'def area(w, h):',
    '    return w * h',
    '',
    'print(area(settings["width"], settings["height"]))',
  ],
  [
    'TODO',
    '[ ] buy milk, eggs and bread',
    '[ ] write the report (due Friday)',
    '[ ] call Sam about the trip',
    '',
    'colors = ["red", "green", "blue", "teal"]',
    'sizes = (10, 20, 30)',
    'total = len(colors) * len(sizes)',
  ],
];

export const sandboxId = (index: number) => `${SANDBOX_PREFIX}${((index % SANDBOX_TEXTS.length) + SANDBOX_TEXTS.length) % SANDBOX_TEXTS.length}`;

export function sandboxIndex(id: string): number | null {
  if (!id.startsWith(SANDBOX_PREFIX)) return null;
  const n = Number(id.slice(SANDBOX_PREFIX.length));
  return Number.isInteger(n) && n >= 0 && n < SANDBOX_TEXTS.length ? n : null;
}

/** The practice "level": the target is the text itself, and the game screen never finishes it. */
export function sandboxLevel(index: number, allowed: readonly string[], title: Localized, intro: Localized[]): EditLevel {
  const text = [...SANDBOX_TEXTS[index]!];
  return {
    kind: 'edit',
    id: sandboxId(index),
    version: 1,
    chapter: 0,
    title,
    intro,
    newCommands: [],
    text,
    start: { line: 0, ch: 0 },
    target: text,
    allowed: [...allowed],
    recommended: { keys: [], reason: { en: '' } },
    best: { keys: [], proven: false },
    hints: [{ en: '' }, { en: '' }],
    practice: true,
  };
}
