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
