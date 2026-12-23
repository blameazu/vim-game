import type { Localized, MoveLevel, Pos } from '../core/types';
import type { solveShortest } from '../core/solver';
import { splitCommands } from '../core/commands';
import { FIND, JUMP, LINE } from './helpers';
import { KATA_POOL } from './kataPool';

/**
 * Kata (stage 5): endless random movement practice. A seed picks a text, a
 * start and four targets; the solver finds the proven shortest path, which
 * becomes the recommended path, so stars and the coach work as in any level.
 */

export const KATA_TARGETS = 4;

export const KATA_SETS = [
  { id: 'lines', after: 'move-mix', chapter: 2, allowed: LINE },
  { id: 'finds', after: 'find-challenge', chapter: 3, allowed: FIND },
  // No `/` or `n`: search is never proven shortest, and kata paths must be.
  { id: 'jumps', after: 'jump-challenge', chapter: 4, allowed: JUMP.filter((c) => c !== '/' && c !== 'n') },
] as const;
export type KataSetId = (typeof KATA_SETS)[number]['id'];

/** Short texts to practice on: code and plain English, with empty lines for `{` and `}`. */
export const KATA_TEXTS: readonly (readonly string[])[] = [
  ['function add(a, b) {', '  return a + b;', '}', '', 'const sum = add(2, 3);', 'console.log(sum);'],
  ['The quick brown fox', 'jumps over the lazy dog.', '', 'Then it takes a nap', 'under a big old tree.'],
  ['if (ready) {', '  start(game);', '} else {', '  wait(1000);', '}'],
  ['name = "vim"', 'version = 9', '', '[keys]', 'save = ":w"', 'quit = ":q"'],
  ['for item in items:', '    if item.done:', '        continue', '    print(item.name)', '', 'print("all done")'],
  ['Roses are red,', 'violets are blue,', 'Vim has modes', 'and so do you.'],
  ['const user = {', '  id: 42,', '  name: "Ada",', '  admin: false,', '};'],
  ['git add .', 'git commit -m "fix typo"', '', 'git push origin main', 'git log --oneline'],
  ['<ul>', '  <li>Milk</li>', '  <li>Bread</li>', '  <li>Eggs</li>', '</ul>'],
  ['Monday: write tests', 'Tuesday: fix bugs', '', 'Wednesday: ship it', 'Thursday: rest'],
  ['let total = 0;', 'for (const n of list) {', '  total += n * 2;', '}', 'return total;'],
  ['SELECT name, age', 'FROM users', 'WHERE age > 18', 'ORDER BY name;'],
  ['def greet(name):', '    msg = f"Hi, {name}!"', '    return msg', '', 'greet("Bob")'],
  ['A cat sat on a mat.', 'A dog sat on a log.', '', 'The frog sat on a box,', 'and the fox did not.'],
  ['matrix = [', '  [1, 2, 3],', '  [4, 5, 6],', '  [7, 8, 9],', ']'],
  ['body {', '  margin: 0;', '  color: #333;', '}', '', 'h1 { font-size: 2em; }'],
];

/** A small seeded random generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Every position on a letter, digit or sign (not a space): places worth landing on. */
function spots(lines: readonly string[]): Pos[] {
  const out: Pos[] = [];
  lines.forEach((line, i) => {
    for (let ch = 0; ch < line.length; ch++) if (line[ch] !== ' ') out.push({ line: i, ch });
  });
  return out;
}

const far = (a: Pos, b: Pos) => Math.abs(a.line - b.line) + Math.abs(a.ch - b.ch) >= 4;

export interface Kata {
  set: KataSetId;
  seed: number;
  level: MoveLevel;
}

/** Seeds with a stored proven path, per set. */
export const kataSeeds = (set: KataSetId): number[] => Object.keys(KATA_POOL[set] ?? {}).map(Number);

/**
 * The kata for a set and seed: the same seed always gives the same kata.
 * Pool seeds use the stored proven path; `solve` finds the path instead (slow; for the pool script).
 */
/** A text, a start and `count` targets for a seed: the same seed always gives the same ones. */
export function pickTargets(seed: number, count: number): { text: readonly string[]; start: Pos; goals: Pos[] } {
  const r = rng(seed);
  const text = KATA_TEXTS[Math.floor(r() * KATA_TEXTS.length)]!;
  const all = spots(text);
  const pick = () => all[Math.floor(r() * all.length)]!;
  const start = pick();
  const goals: Pos[] = [];
  let at = start;
  for (let tries = 0; goals.length < count && tries < 500; tries++) {
    const p = pick();
    // Each target a few steps away from the last one, so every move is a real choice.
    if (far(at, p) && !goals.some((g) => g.line === p.line && g.ch === p.ch)) {
      goals.push(p);
      at = p;
    }
  }
  return { text, start, goals };
}

export function makeKata(set: KataSetId, seed: number, opts: { solve?: typeof solveShortest } = {}): Kata {
  const def = KATA_SETS.find((s) => s.id === set)!;
  const { text, start, goals } = pickTargets(seed, KATA_TARGETS);
  const allowed = [...def.allowed];
  const stored = opts.solve ? undefined : KATA_POOL[set]?.[seed];
  const best = stored !== undefined ? { keys: stored.split(' '), proven: true } : opts.solve?.(text, start, goals, allowed);
  if (!best) throw new Error(`No stored path for seed ${seed}.`);
  const first = splitCommands(best.keys)[0];
  const firstKeys = first ? best.keys.slice(first.from, first.to).join('') : '';
  const level: MoveLevel = {
    kind: 'move',
    id: `kata-${set}-${seed}`,
    version: 1,
    chapter: def.chapter,
    title: KATA_TITLES[set],
    intro: [
      {
        en: 'Kata: reach four random targets in order. The solver knows the shortest path. Can you match it?',
        'zh-TW': '型：依序踩到四個隨機目標。求解器知道最短的走法，你追得上嗎？',
      },
    ],
    newCommands: [],
    text: [...text],
    start,
    goals,
    allowed,
    recommended: {
      keys: best.keys,
      reason: { en: 'This is the shortest path the solver found for these targets.', 'zh-TW': '這是求解器為這些目標找到的最短走法。' },
    },
    best: { keys: best.keys, proven: best.proven },
    unlockAfter: def.after,
    hints: [
      { en: 'Look where target 1 is, then pick the command that gets closest in one go.', 'zh-TW': '看清楚目標 1 在哪裡，再選一個一次就最接近的指令。' },
      { en: `Start with \`${firstKeys}\`.`, 'zh-TW': `先按 \`${firstKeys}\`。` },
    ],
  };
  return { set, seed, level };
}

export const KATA_TITLES: Record<KataSetId, Localized> = {
  lines: { en: 'Kata: words and lines', 'zh-TW': '型：字與行' },
  finds: { en: 'Kata: precise jumps', 'zh-TW': '型：精準跳躍' },
  jumps: { en: 'Kata: big jumps', 'zh-TW': '型：大範圍跳躍' },
};

/** A random pool seed for a set, different from the last one when possible. */
export function newKataSeed(set: KataSetId, last?: number): number {
  const seeds = kataSeeds(set).filter((s) => s !== last);
  return seeds[Math.floor(Math.random() * seeds.length)] ?? 1;
}

const cache = new Map<string, Kata>();

/**
 * The kata a level id belongs to, for the result screen and records. The same
 * id always gives the same object: the game screen treats a new level object
 * as a new level (it would save the attempt and start over on every render).
 */
export function kataFromId(id: string): Kata | null {
  const hit = cache.get(id);
  if (hit) return hit;
  const m = /^kata-(lines|finds|jumps)-(\d+)$/.exec(id);
  if (!m) return null;
  const [set, seed] = [m[1] as KataSetId, Number(m[2])];
  // Only seeds with a stored path: solving one would need the solver, which the home screen does not load.
  if (KATA_POOL[set]?.[seed] === undefined) return null;
  const kata = makeKata(set, seed);
  cache.set(id, kata);
  return kata;
}
