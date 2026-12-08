import type { KeyValueStore } from './storage';

/** Display settings, kept apart from progress so a bad value never touches the save. */
export const SETTINGS_KEY = 'vim-path-coach/settings';

export type TextSize = 's' | 'm' | 'l';
/** 'auto' follows the browser language. */
export type LanguagePref = 'auto' | 'en' | 'zh-TW';
export interface Settings {
  version: 1;
  textSize: TextSize;
  language: LanguagePref;
}

export const defaultSettings = (): Settings => ({ version: 1, textSize: 'm', language: 'auto' });

const isSize = (v: unknown): v is TextSize => v === 's' || v === 'm' || v === 'l';
const isLanguage = (v: unknown): v is LanguagePref => v === 'auto' || v === 'en' || v === 'zh-TW';

export function loadSettings(store: KeyValueStore | null): Settings {
  try {
    const raw = JSON.parse(store?.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    // Each field falls back on its own, so an older file (no language) keeps its text size.
    if (raw && raw.version === 1) {
      const d = defaultSettings();
      return { version: 1, textSize: isSize(raw.textSize) ? raw.textSize : d.textSize, language: isLanguage(raw.language) ? raw.language : d.language };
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
