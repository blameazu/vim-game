/** Zero-based cursor position. */
export interface Pos {
  line: number;
  ch: number;
}

/** A key in Vim notation: a single character like "w" or "$", or a named key like "<Esc>". */
export type Key = string;

/** Text that can be translated later. English is required. */
export interface Localized {
  en: string;
  'zh-TW'?: string;
}

export interface CommandIntro {
  keys: string;
  description: Localized;
}

export interface KnownSolution {
  keys: Key[];
  /** True if the solver proved no shorter path exists with this level's commands. */
  proven: boolean;
}

/** Another sensible way to finish a level, besides the recommended one. */
export interface Way {
  /** What it is, in a few words. */
  name: Localized;
  keys: Key[];
  /** When it is the better choice. */
  when: Localized;
}

/** Earlier and later versions of a text, for levels about undo and redo. */
export interface EditHistory {
  /** Older texts, oldest first: `u` goes back through them from the end. */
  undo: string[][];
  /** Newer texts that were undone: `Ctrl-r` goes forward through them from the start. */
  redo: string[][];
}

interface LevelBase {
  id: string;
  /** Bump when text, goals, allowed commands or the recommended path change. */
  version: number;
  chapter: number;
  title: Localized;
  /** Short tutorial lines shown during the level. */
  intro: Localized[];
  /** Commands introduced by this level. */
  newCommands: CommandIntro[];
  text: string[];
  start: Pos;
  /**
   * Commands the player may use. Motions and actions by name ("w", "gg", "x"),
   * operators ("d"), doubled operators ("dd"), text objects ("iw", 'i"'),
   * "count" for number prefixes and Ex commands (":wq").
   */
  allowed: string[];
  recommended: {
    keys: Key[];
    reason: Localized;
    /** Required when a shorter solution is known. */
    whyLonger?: Localized;
  };
  /** Shortest proven (motion levels) or best known solution. */
  best: KnownSolution;
  /** The most keys that still earn 3 stars, where a longer way is as good a choice (see scoring.parOf). */
  par?: number;
  /** The recommended way with longer, just as sensible keys in places (src/levels/alike.ts). */
  alike?: Key[];
  /** Two-step hint: first the direction, then the command. */
  hints: [Localized, Localized];
  /** Daily puzzles and real tasks: open once this level is finished. */
  unlockAfter?: string;
  /** A long file, shown in a window of SCREEN_ROWS lines with line numbers. */
  scroll?: boolean;
  /** A short stop between editing levels: only moving, with commands taught long before. Can be left out. */
  stop?: boolean;
}

/** Move the cursor onto targets, in order. */
export interface MoveLevel extends LevelBase {
  kind: 'move';
  goals: Pos[];
}

/** Keys pressed before a level starts, and the text and place they were pressed in. */
export interface Before {
  text: string[];
  start: Pos;
  keys: Key[];
}

/** Change the text to match the target, and end in Normal mode. */
export interface EditLevel extends LevelBase {
  kind: 'edit';
  target: string[];
  /** The level also needs `:wq`. */
  requireWq?: boolean;
  /** Start with this text in the undo history (so `u` brings it back). */
  undoFrom?: string[];
  /** Start with changes already made or undone. */
  history?: EditHistory;
  /** What was already typed when the level starts, for commands that go back to it (`gi`, `g;`). It ends in `text` and at `start`. */
  before?: Before;
  /** What the clipboard holds when the level starts (`"+p`). The game never touches the real one. */
  clipboard?: string;
  /** The level also needs this text in the clipboard at the end (`"+y`). */
  copyTarget?: string;
  /** Other sensible ways, explained on the result screen. */
  ways?: Way[];
  /** Free practice: no goal, no score, nothing saved. */
  practice?: boolean;
}

export type Level = MoveLevel | EditLevel;

/**
 * What the pages around a level need to know of it: progress, names and commands. The home screen loads only
 * this much of each level (src/levels/outline.ts); the texts and hints come with the level itself. A Level is one too.
 */
export type LevelInfo = Pick<LevelBase, 'id' | 'version' | 'chapter' | 'title' | 'newCommands' | 'allowed' | 'unlockAfter' | 'stop' | 'par'> & {
  kind: Level['kind'];
  recommended: Pick<LevelBase['recommended'], 'keys'>;
};

export interface KeyStroke {
  key: Key;
  /** Milliseconds since the attempt started. */
  t: number;
}

export interface PlayRecord {
  levelId: string;
  levelVersion: number;
  startedAt: string;
  keys: KeyStroke[];
  totalKeys: number;
  stars: number;
  completed: boolean;
  /** 0, 1 or 2 hint steps shown. */
  hintsUsed: number;
  /** How the level was started. Missing means from the level list. */
  mode?: PlayMode;
}

/** Ways to play a level besides the level list. */
export type PlayMode =
  | { kind: 'daily'; date: string; tier: DailyTier }
  /** `blind`: from memory, so the screen does not say which command it is about. */
  | { kind: 'review'; command: string; blind?: true }
  | { kind: 'task' }
  | { kind: 'kata'; set: string }
  /** The daily shortest puzzle of a UTC date. */
  | { kind: 'golf'; date: string };

export type DailyTier = 'beginner' | 'advanced';
