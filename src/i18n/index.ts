import type { Localized } from '../core/types';
import { en, type Strings } from './en';

export type Locale = 'en';

// Only English for now. Later: pick a locale and fall back to English.
export const strings: Strings = en;
export const locale: Locale = 'en';

/** Pick the current locale's text from level data. */
export function loc(text: Localized): string {
  return text.en;
}
