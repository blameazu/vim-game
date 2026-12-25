import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (dir: string, ext: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(ext))
    .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
    .join('\n');

it('every kind of button in the code has a style', () => {
  const css = read('src/styles', '.css');
  const used = new Set(read('src/ui', '.tsx').match(/(?<![\w-])btn-[a-z]+/g));
  expect(used.size).toBeGreaterThan(3);
  expect([...used].filter((c) => !css.includes(`.${c}`))).toEqual([]);
});

it('colors and typefaces are written in the theme only, so one file changes the look', () => {
  // The pixel art (its scenes are gradients), the rewards that show its colors, and the sheet for the printer have colors of their own.
  const files = readdirSync('src/styles').filter((f) => f.endsWith('.css') && !['00-theme.css', '02-monk.css', '08-real-vim.css'].includes(f));
  const wrong = files.flatMap((f) =>
    readFileSync(`src/styles/${f}`, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((line) => !/gradient\(|\.swatch \{/.test(line))
      .filter((line) => /:.*(#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\()/i.test(line) || /font-family:(?! *(var\(|inherit))/.test(line))
      .map((line) => `${f}: ${line.trim()}`),
  );
  expect(wrong).toEqual([]);
});
