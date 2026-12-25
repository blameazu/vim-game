import { locale } from '../i18n';

/** One character of the part that the first levels need, or nothing while the site has no typeface of its own (vite.config.ts). */
declare const START_LETTER: string;

/** Loads the characters of the first levels while the player still looks at home, so that a level opens in its own typeface. */
export async function loadStartLetters(): Promise<void> {
  if (!START_LETTER || locale !== 'zh-TW') return;
  await document.fonts.load(`1em ${getComputedStyle(document.body).fontFamily}`, START_LETTER);
}
