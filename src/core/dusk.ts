import { missedCommands } from './commands';
import { EDIT_LADDER, LADDER, mastery, msTargetOf, openOf, taught, type EndlessData, type Round, type Track } from './endless';
import { ROAD_STEPS } from './duskData';
import type { Key } from './types';

/**
 * Before dark (stage 154): a run that always ends. Every target is a step along the path and brings some light back;
 * the night comes closer all the time, and on every road a target brings less. Between two roads the player rests at
 * a camp and chooses the next: the commands they are weaker at give more light. How far they get is the score.
 * The rules only; no React, no clock of its own.
 */

/** Light when a run starts, and the most there can be, in ms. */
export const START_LIGHT = 20_000;
export const MAX_LIGHT = 30_000;
/** What another target costs when this one is given up. */
export const SKIP_COST = 2_000;
/** Every key more than needed takes this much off what a target brings. */
const EXTRA_KEY = 600;
/** Each road's targets bring this much of what the road before gave. */
const LESS = 0.86;

/** The light a finished target brings on road `road` (from 0). Never less than nothing. */
export function lightOf(road: number, edit: boolean, best: number, used: number): number {
  // Typing a word is faster than finding a way: past a few keys, each needs less time.
  const keys = Math.min(best, 4) * 1000 + Math.max(0, best - 4) * 400;
  const full = (2800 + (edit ? 2000 : 0) + keys) * LESS ** road;
  return Math.max(0, Math.round(full - EXTRA_KEY * Math.max(0, used - best)));
}

/** How long the shortest paths are on road `road`: an index of LENGTH_BANDS. */
export const bandOf = (road: number) => Math.min(3, Math.floor((road + 1) / 2));

export interface Road {
  id: string;
  kind: Track;
  /** What its targets ask for (names as in endless practice). */
  commands: string[];
  /** Light it gives at once, in ms. */
  gift: number;
}

/** Commands that belong together. */
const GROUPS: readonly { id: string; kind: Track; commands: readonly string[] }[] = [
  { id: 'steps', kind: 'move', commands: ['h', 'j', 'k', 'l', 'count'] },
  { id: 'words', kind: 'move', commands: ['w', 'b', 'e', 'ge'] },
  { id: 'line', kind: 'move', commands: ['0', '$', '^'] },
  { id: 'find', kind: 'move', commands: ['f', 'F', 't', 'T'] },
  { id: 'big', kind: 'move', commands: ['W', 'B', 'E', 'gE'] },
  { id: 'far', kind: 'move', commands: ['gg', 'G', '}', '{'] },
  { id: 'half', kind: 'move', commands: ['<C-d>', '<C-u>'] },
  { id: 'lines', kind: 'move', commands: ['+', '-'] },
  { id: 'star', kind: 'move', commands: ['*', '#'] },
  { id: 'letters', kind: 'edit', commands: ['x', 'r', '~', 'xp'] },
  { id: 'rows', kind: 'edit', commands: ['dd', 'J', '>>', 'dap'] },
  { id: 'cut', kind: 'edit', commands: ['dw', 'D', 'daw', 'da"'] },
  { id: 'change', kind: 'edit', commands: ['cw', 'ciw', 'C', 'S'] },
  { id: 'add', kind: 'edit', commands: ['A', 'I', 'o', 'O'] },
  { id: 'inside', kind: 'edit', commands: ['ci"', 'ci('] },
  { id: 'repeat', kind: 'edit', commands: ['.', 'n.', 'cgn', 'q'] },
  { id: 'copy', kind: 'edit', commands: ['yyp', 'ddp'] },
  { id: 'numbers', kind: 'edit', commands: ['<C-a>', '<C-v>', 'gU'] },
];

export interface Known {
  moves: string[];
  edits: string[];
}

/** Moves and edits a run may ask for: taught on the path, or played a few times in endless practice. Someone new to both gets the open ones. */
export function knownOf(d: EndlessData, learned: ReadonlySet<string>): Known {
  const of = (track: Track, ladder: readonly string[]) => {
    const known = ladder.filter((c) => taught(c, track, learned) || (d.skills[c]?.length ?? 0) >= 3);
    return known.length > 0 ? known : track === 'move' || learned.size === 0 ? openOf(d, track) : [];
  };
  const moves = of('move', LADDER);
  return { moves: [...new Set(['h', 'j', 'k', 'l', ...moves])], edits: of('edit', EDIT_LADDER) };
}

/** How well the player knows a road, 0 to 1. */
const strength = (d: EndlessData, commands: readonly string[]) => commands.reduce((a, c) => a + mastery(d.skills[c], msTargetOf(d, c)), 0) / commands.length;

/** Light for taking a road: the one of the two the player knows less well gives more, so there is always something to weigh. Less on later roads, in whole seconds. */
const giftOf = (known: 'less' | 'more', road: number) => 1000 * (known === 'less' ? Math.max(2, Math.round(8 * LESS ** road)) : Math.max(1, Math.round(4 * LESS ** road)));

/** Light after a gain. Targets fill it up to MAX_LIGHT; a road's gift may go over that, and is not taken away again. */
export const brighter = (light: number, gained: number) => Math.max(light, Math.min(MAX_LIGHT, light + gained));

/**
 * A camp reached in broad daylight: the next road is skipped, and its steps count (stage 154). The first roads are
 * slow for someone who knows Vim; this takes them to where the night is a match for them.
 */
export const shortcut = (light: number) => light >= MAX_LIGHT - 1_000;

/**
 * Two roads to choose from, not the one just walked: one the player is weak at, and another, moves beside edits where
 * there are both. `n`: the number of the road, from 0. `weak`: the command that cost the last run the most light; its road comes first.
 */
export function roadsFrom(d: EndlessData, known: Known, last: string | null, n: number, random: () => number, weak?: string | null): Road[] {
  const all = GROUPS.map((g) => {
    const commands = g.commands.filter((c) => (g.kind === 'move' ? known.moves : known.edits).includes(c));
    return { ...g, commands, s: commands.length ? strength(d, commands) : 1 };
  }).filter((g) => g.commands.length > 0 && !(g.id === 'steps' && g.commands.length < 2));
  const free = all.filter((g) => g.id !== last);
  const pool = free.length > 1 ? free : all;
  const pick = (list: typeof pool) => {
    // `steps` is easy whatever the player knows: it comes up when there is little else.
    const weights = list.map((g) => (g.id === 'steps' && list.length > 3 ? 0.1 : 1) * (1.15 - g.s));
    let x = random() * weights.reduce((a, w) => a + w, 0);
    return list[Math.max(0, weights.findIndex((w) => (x -= w) < 0))]!;
  };
  const first = pool.find((g) => weak && g.commands.includes(weak)) ?? pick(pool);
  const others = pool.filter((g) => g !== first);
  const other = others.filter((g) => g.kind !== first.kind);
  const second = others.length === 0 ? null : pick(other.length > 0 ? other : others);
  const two = [first, ...(second ? [second] : [])];
  // Equally well known (new players know neither): the one that is taught later.
  const less = [...two].sort((a, b) => a.s - b.s || GROUPS.findIndex((g) => g.id === b.id) - GROUPS.findIndex((g) => g.id === a.id))[0];
  const roads = two.map((g): Road => ({ id: g.id, kind: g.kind, commands: g.commands, gift: giftOf(g === less ? 'less' : 'more', n) }));
  // The weak one is not always on the same side.
  return random() < 0.5 ? roads : roads.reverse();
}

/** Whether a run can start with a road about this command. */
export const hasRoad = (known: Known, command: string) => GROUPS.some((g) => g.commands.includes(command) && (g.kind === 'move' ? known.moves : known.edits).includes(command));

/** One finished target of a run. */
export interface Step {
  round: Round;
  keys: Key[];
  ms: number;
}

/** What cost a run the most light: a command left out, with its worst target, or, with no key too many, the slowest. */
export type Loss =
  | { kind: 'keys'; command: string; times: number; extra: number; keys: Key[]; best: Key[] }
  | { kind: 'slow'; command: string; msPerKey: number };

const extraOf = (s: Step) => Math.max(0, s.keys.length - s.round.best.length);

export function biggestLoss(steps: readonly Step[]): Loss | null {
  const by = new Map<string, Step[]>();
  for (const s of steps.filter((x) => extraOf(x) > 0)) {
    // An edit is named whole (`dw`, not `d`): that is what a road is about, and what the player can look up.
    const c = s.round.target ? s.round.focus : (missedCommands(s.keys, s.round.best, 1)[0] ?? s.round.focus);
    by.set(c, [...(by.get(c) ?? []), s]);
  }
  const total = (list: readonly Step[]) => list.reduce((a, s) => a + extraOf(s), 0);
  const worst = [...by].sort((a, b) => total(b[1]) - total(a[1]))[0];
  if (worst) {
    const [command, list] = worst;
    const at = [...list].sort((a, b) => extraOf(b) - extraOf(a) || a.round.best.length - b.round.best.length)[0]!;
    return { kind: 'keys', command, times: list.length, extra: total(list), keys: at.keys, best: at.round.best };
  }
  const slow = new Map<string, { ms: number; keys: number; n: number }>();
  for (const { round, ms } of steps) {
    const was = slow.get(round.focus) ?? { ms: 0, keys: 0, n: 0 };
    slow.set(round.focus, { ms: was.ms + ms, keys: was.keys + round.best.length, n: was.n + 1 });
  }
  const list = [...slow].filter(([, v]) => v.n >= 2).sort((a, b) => b[1].ms / b[1].keys - a[1].ms / a[1].keys);
  // With one command only there is nothing to compare it with.
  return list.length > 1 ? { kind: 'slow', command: list[0]![0], msPerKey: list[0]![1].ms / list[0]![1].keys } : null;
}

/** The land a road runs through: shore, woods, snow, three roads each, and around again. */
export const landOf = (road: number) => Math.floor(road / 3) % 3;
export { ROAD_STEPS };
