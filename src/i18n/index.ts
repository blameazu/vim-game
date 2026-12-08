import type { Localized } from '../core/types';
import { loadSettings, type LanguagePref } from '../core/settings';
import { en, type Strings } from './en';
import { zhTW } from './zh-TW';
import { ZH_LEVELS } from './zh-TW-levels';

export type Locale = 'en' | 'zh-TW';

/** The locale for a setting: 'auto' picks Chinese for zh-TW, zh-Hant, zh-HK and zh-MO browsers, else English. */
export function pickLocale(pref: LanguagePref, browser: readonly string[]): Locale {
  if (pref !== 'auto') return pref;
  for (const tag of browser) {
    const t = tag.toLowerCase();
    if (/^zh-(tw|hk|mo|hant)\b/.test(t)) return 'zh-TW';
    if (t.startsWith('zh')) return 'zh-TW'; // Simplified readers still read Traditional better than English.
    if (t.startsWith('en')) return 'en';
  }
  return 'en';
}

function startLocale(): Locale {
  try {
    const store = typeof localStorage === 'undefined' ? null : localStorage;
    const langs = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
    return pickLocale(loadSettings(store).language, langs);
  } catch {
    return 'en';
  }
}

/**
 * Chosen once at startup: screens read `strings` when their module loads, so a
 * language change saves the setting and reloads the page.
 */
export const locale: Locale = startLocale();
export const strings: Strings = locale === 'zh-TW' ? zhTW : en;

const zhLevels = ZH_LEVELS;

/** Level text in a locale. Missing translations fall back to English. */
export function locIn(text: Localized, l: Locale): string {
  if (l === 'en') return text.en;
  return text[l] ?? zhLevels[text.en] ?? text.en;
}

/** Pick the current locale's text from level data. */
export function loc(text: Localized): string {
  return locIn(text, locale);
}
