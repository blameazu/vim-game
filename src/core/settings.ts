import { isNewer } from './isNewer';
import type { KeyValueStore } from './storage';

/** Display settings, kept apart from progress so a bad value never touches the save. */
export const SETTINGS_KEY = 'vim-path-coach/settings';

export type TextSize = 's' | 'm' | 'l';
/** 'auto' follows the browser language. */
export type LanguagePref = 'auto' | 'en' | 'zh-TW';
/** 'effects' leaves out the click on every key. */
export type SoundPref = 'off' | 'effects' | 'all';
/** Cosmetic choices (stage 4). Whether a choice is unlocked is checked where it is used. */
export interface Look {
  gi: string;
  dojo: string;
  cursor: string;
}
export interface Settings {
  version: 1;
  textSize: TextSize;
  language: LanguagePref;
  /** Pure terminal mode: no character art anywhere. */
  terminal: boolean;
  look: Look;
  /** Show the ghost of the best finish when replaying a movement level. */
  ghost: boolean;
  /** Anonymous level stats (stage 13): null until the player answers. */
  stats: boolean | null;
  sound: SoundPref;
}

export const defaultLook = (): Look => ({ gi: 'indigo', dojo: 'night', cursor: 'classic' });
export const defaultSettings = (): Settings => ({ version: 1, textSize: 'm', language: 'auto', terminal: false, look: defaultLook(), ghost: false, stats: null, sound: 'effects' });

const isSize = (v: unknown): v is TextSize => v === 's' || v === 'm' || v === 'l';
const isLanguage = (v: unknown): v is LanguagePref => v === 'auto' || v === 'en' || v === 'zh-TW';
const isSound = (v: unknown): v is SoundPref => v === 'off' || v === 'effects' || v === 'all';

export function loadSettings(store: KeyValueStore | null): Settings {
  try {
    const raw = JSON.parse(store?.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    // Each field falls back on its own, so an older file (no language) keeps its text size.
    if (raw && (raw.version === 1 || isNewer(raw.version, 1))) {
      const d = defaultSettings();
      const look = (raw.look ?? {}) as Partial<Look>;
      const word = (v: unknown, fallback: string) => (typeof v === 'string' && /^[a-z]{1,20}$/.test(v) ? v : fallback);
      return {
        version: 1,
        textSize: isSize(raw.textSize) ? raw.textSize : d.textSize,
        language: isLanguage(raw.language) ? raw.language : d.language,
        terminal: typeof raw.terminal === 'boolean' ? raw.terminal : d.terminal,
        look: { gi: word(look.gi, d.look.gi), dojo: word(look.dojo, d.look.dojo), cursor: word(look.cursor, d.look.cursor) },
        ghost: typeof raw.ghost === 'boolean' ? raw.ghost : d.ghost,
        stats: typeof raw.stats === 'boolean' ? raw.stats : d.stats,
        sound: isSound(raw.sound) ? raw.sound : d.sound,
      };
    }
  } catch {
    // Broken or blocked storage: defaults.
  }
  return defaultSettings();
}

export function saveSettings(store: KeyValueStore | null, s: Settings): boolean {
  try {
    if (!store) return false;
    store.setItem(SETTINGS_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
