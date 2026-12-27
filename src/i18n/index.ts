import type { Localized } from '../core/types';
import { loadSettings, saveSettings, type LanguagePref } from '../core/settings';
import { en, type Strings } from './en';
import type { PageStrings } from './en-pages';
import { shortKey } from './shortKey';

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
    const settings = loadSettings(store);
    const locale = pickLocale(settings.language, langs);
    // From the page in Chinese (src/site/zhPage.ts). Kept, or a reload would turn the game into English. A language the player chose stays.
    if (settings.language === 'auto' && locale === 'en' && typeof location !== 'undefined' && new URLSearchParams(location.search).get('lang') === 'zh-TW') {
      saveSettings(store, { ...settings, language: 'zh-TW' });
      return 'zh-TW';
    }
    return locale;
  } catch {
    return 'en';
  }
}

/**
 * Chosen once at startup, before the screens load: they read `strings` when
 * their module loads, so a language change saves the setting and reloads the
 * page. Chinese text is a separate chunk, loaded only when needed.
 */
export let locale: Locale = 'en';
export let strings: Strings = en;
/** The Chinese text, once loaded. It holds the other pages' text too; English keeps that apart (./pages). */
export let chinese: (Strings & PageStrings) | null = null;
/** By the English text, or, in the file the built game loads, by its short key (vite.config.ts). */
let levelTable: Record<string, string> = {};

/** Switch the locale (loads its text). Call before any screen module is imported. */
export async function setLocale(l: Locale): Promise<void> {
  if (l === 'zh-TW') {
    const [ui, table] = await Promise.all([import('./zh-TW'), import('./zh-TW-outline')]);
    strings = ui.zhTW;
    chinese = ui.zhTW;
    levelTable = table.ZH_OUTLINE;
  } else {
    strings = en;
    chinese = null;
    levelTable = {};
  }
  locale = l;
}

/** The rest of the levels' text. Every screen beside home waits for it (src/ui/lazyScreen.ts); English comes with the levels. */
export async function loadLevelText(): Promise<void> {
  if (locale === 'zh-TW') levelTable = { ...levelTable, ...(await import('./zh-TW-levels')).ZH_LEVELS };
}

/** Pick the locale from the settings and browser, and load it. Falls back to English if loading fails. */
export async function loadLocale(): Promise<Locale> {
  try {
    await setLocale(startLocale());
  } catch {
    await setLocale('en');
  }
  return locale;
}

/** Text for one page, written where it is used: a page that loads on its own keeps its words with it. */
export const say = (en: string, zh: string): string => (locale === 'en' ? en : zh);

/** Level text in the current locale. Missing translations fall back to English. */
export function loc(text: Localized): string {
  if (locale === 'en') return text.en;
  return text[locale] ?? levelTable[text.en] ?? levelTable[shortKey(text.en)] ?? text.en;
}
