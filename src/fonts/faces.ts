/** A typeface that comes with the site. The build cuts it down to the characters of the game's own texts (cut.ts). */
export interface Face {
  /** The name to use in `--font-ui` and `--font-title` (00-theme.css). */
  family: string;
  /** The whole typeface, in this folder. No player downloads it. */
  file: string;
  /** Its licence, in this folder. The build puts it next to the cut files. */
  licence: string;
  /** For `font-weight`: one weight, or the range this file stands for, such as "400 600". */
  weight?: string;
  /** For a variable typeface: where to fix its axes, such as { wght: 500 }. Without it every weight ships. */
  axes?: Record<string, number>;
  /**
   * How wide this typeface's English is next to Arial's, in percent (`npx vite-node scripts/fonts.ts` tells). English
   * shows in "<family> Fallback", Arial made this wide, until the file is there: then no line breaks elsewhere.
   */
  widthOfArial?: number;
}

/**
 * The one for most words first: home waits for that one only, the others change on the page (vite.config.ts, preloadStart).
 * Every typeface or weight makes a slow line busier; docs/stages/138.md has the numbers.
 */
export const FACES: Face[] = [
  { family: 'Huninn', file: 'Huninn-Regular.woff2', licence: 'huninn-OFL.txt', widthOfArial: 105.3 },
  { family: 'Cubic 11', file: 'Cubic_11.woff2', licence: 'cubic-OFL.txt', widthOfArial: 104 },
];
