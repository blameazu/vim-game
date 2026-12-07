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

export interface Level {
  id: string;
  /** Bump when text, goals, allowed commands or the recommended path change. */
  version: number;
  chapter: number;
  title: Localized;
  /** Short tutorial lines shown before and during the level. */
  intro: Localized[];
  /** Commands introduced by this level (shown highlighted). */
  newCommands: CommandIntro[];
  text: string[];
  start: Pos;
  /** Targets the cursor must land on, in order. */
  goals: Pos[];
  /** Commands the player may use. Each entry is a full command in key notation. */
  allowed: string[];
  recommended: {
    keys: Key[];
    reason: Localized;
  };
}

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
}
