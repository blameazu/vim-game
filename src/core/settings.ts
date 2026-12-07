import type { KeyValueStore } from './storage';

/** Display settings, kept apart from progress so a bad value never touches the save. */
export const SETTINGS_KEY = 'vim-path-coach/settings';

export type TextSize = 's' | 'm' | 'l';
export interface Settings {
  version: 1;
  textSize: TextSize;
}

export const defaultSettings = (): Settings => ({ version: 1, textSize: 'm' });

export function loadSettings(store: KeyValueStore | null): Settings {
  try {
    const raw = JSON.parse(store?.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    if (raw && raw.version === 1 && (raw.textSize === 's' || raw.textSize === 'm' || raw.textSize === 'l')) return { version: 1, textSize: raw.textSize };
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
