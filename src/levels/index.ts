import type { Level } from '../core/types';
import { STAGE1_LEVELS } from './stage1';
import { CH0 } from './ch0-survival';
import { CH1, CH2_CARET, CH3, CH4 } from './ch1-4-moves';
import { CH5, CH6, CH7, CH8 } from './ch5-8-edits';
import { CH9, CH10, CH11, CH12, CH13, CH14_EDITS, CH14_MOVES } from './ch9-12-more';
import { CH15, CH16 } from './ch15-16-new';
import { CH17, CH18, CH19, CH20 } from './ch17-20-more';
import { CH21, CH22, CH23 } from './ch21-23-tools';
import { CH24 } from './ch24-ctrl';
import { CH25 } from './ch25-jumps';
import { CH26 } from './ch26-tags';
import { CH27 } from './ch27-insert-paste';
import { CH28 } from './ch28-replace';
import { CH29 } from './ch29-indent';
import { CH30 } from './ch30-clipboard';
import { CH31 } from './ch31-again';
import { STOPS } from './stops';
import { withAlike } from './alike';
import { DAILY_BEGINNER as BEGINNER, DAILY_ADVANCED as ADVANCED } from './daily';
import { TASKS as BASE_TASKS } from './tasks';

export const DAILY_BEGINNER = BEGINNER.map(withAlike);
export const DAILY_ADVANCED = ADVANCED.map(withAlike);
export const DAILY_POOL = [...DAILY_BEGINNER, ...DAILY_ADVANCED];

/** Visual mode is taught in chapter 13. */
export const VISUAL_CHAPTER = 13;

/**
 * Once learned, Visual mode stays usable where everything learned is asked for: the chapter
 * challenges after its chapter (the last level of each chapter) and the real tasks. Teaching and
 * practice levels keep their lists: V can tie or beat what they teach (Vu vs guu, jVdp vs jddp,
 * VGkkd vs marks).
 */
export function withVisual(level: Level): Level {
  if (level.kind !== 'edit' || level.chapter <= VISUAL_CHAPTER || level.newCommands.length > 0 || level.practice) return level;
  const add = ['v', 'V'].filter((c) => !level.allowed.includes(c));
  return add.length ? { ...level, allowed: [...level.allowed, ...add] } : level;
}

/**
 * Redo is taught in chapter 5. From then on it goes with `u`: it only brings back what the player undid, so it
 * cannot make a shorter way. Levels that start with undone changes say themselves what they allow.
 */
export function withRedo(level: Level): Level {
  if (level.kind !== 'edit' || !level.allowed.includes('u') || level.allowed.includes('<C-r>') || level.history || level.undoFrom) return level;
  return { ...level, allowed: [...level.allowed, '<C-r>'] };
}

/** The last level of each chapter: its challenge. */
const challengeOnly = (levels: readonly Level[]): Level[] =>
  levels.map((l, i) => (levels[i + 1]?.chapter !== l.chapter ? withVisual(l) : l));

export const TASKS = BASE_TASKS.map((t) => withAlike(withRedo(withVisual(t)))) as typeof BASE_TASKS;

const [hjkl, wb, e, zeroDollar, mix] = STAGE1_LEVELS as [Level, Level, Level, Level, Level];

/** Put each stop after the level it names. */
const withStops = (levels: readonly Level[]): Level[] => levels.flatMap((l) => (STOPS[l.id] ? [l, STOPS[l.id]!] : [l]));

const redoOnwards = (levels: readonly Level[]): Level[] => {
  const from = levels.findIndex((l) => l.newCommands.some((c) => c.keys === '<C-r>'));
  return levels.map((l, i) => (i > from ? withRedo(l) : l));
};

/** Every level in play order. */
export const LEVELS: readonly Level[] = redoOnwards(challengeOnly(withStops([
  ...CH0,
  hjkl,
  ...CH1,
  wb,
  e,
  zeroDollar,
  CH2_CARET,
  mix,
  ...CH3,
  ...CH4,
  ...CH5,
  ...CH6,
  ...CH7,
  ...CH8,
  ...CH9,
  ...CH10,
  ...CH11,
  ...CH12,
  ...CH13,
  ...CH14_MOVES,
  ...CH14_EDITS,
  ...CH15,
  ...CH16,
  ...CH17,
  ...CH18,
  ...CH19,
  ...CH20,
  ...CH21,
  ...CH22,
  ...CH23,
  ...CH24,
  ...CH25,
  ...CH26,
  ...CH27,
  ...CH28,
  ...CH29,
  ...CH30,
  ...CH31,
]))).map(withAlike);

/** Every playable level: the main path, the daily pool and the real tasks. */
export const ALL_LEVELS: readonly Level[] = [...LEVELS, ...DAILY_POOL, ...TASKS];

const BY_ID = new Map(ALL_LEVELS.map((l) => [l.id, l]));

export function levelById(id: string): Level | undefined {
  return BY_ID.get(id);
}
