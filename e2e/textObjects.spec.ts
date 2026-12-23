import { test, expect } from './fixtures';
import { parseKeys } from '../src/core/keys';

// Stage 38: `it`, `at`, quotes and what d, y and P do with them. Each case was run in Vim 9.1.
const doc = ['<ul class="x">', '  <li>One <b>big</b><br> tag</li>', '  <li></li>', '</ul>', 'say "a b" and "c"', '', 'end "x'];
const li = (text: string) => [doc[0]!, text, ...doc.slice(2)];
const say = (text: string) => [...doc.slice(0, 4), text, ...doc.slice(5)];

const CASES: [line: number, ch: number, keys: string, text: string[], cursor: [number, number]][] = [
  [1, 8, 'dit', li('  <li></li>'), [1, 6]],
  [1, 15, 'dit', li('  <li>One <b></b><br> tag</li>'), [1, 13]],
  [1, 13, 'dat', li('  <li>One <br> tag</li>'), [1, 10]],
  [1, 22, 'dit', li('  <li></li>'), [1, 6]],
  [1, 0, 'dat', li('  '), [1, 1]],
  [1, 8, 'vitd', li('  <li></li>'), [1, 6]],
  [1, 15, 'yatP', li('  <li>One <b>big</b><b>big</b><br> tag</li>'), [1, 19]],
  [2, 4, 'citX<Esc>', [...doc.slice(0, 2), '  <li>X</li>', ...doc.slice(3)], [2, 6]],
  [0, 3, 'dat', doc.slice(4), [0, 0]],
  [0, 3, 'dit', ['<ul class="x"></ul>', ...doc.slice(4)], [0, 14]],
  // Outside of every tag the command is given up, and cit does not start typing.
  [4, 0, 'dit', doc, [4, 0]],
  [4, 0, 'cit<Esc>', doc, [4, 0]],
  [4, 0, 'ci"Z<Esc>', say('say "Z" and "c"'), [4, 5]],
  [4, 5, 'da"', say('say and "c"'), [4, 4]],
  [4, 8, 'di"', say('say "" and "c"'), [4, 5]],
  [4, 10, 'di"', say('say "a b""c"'), [4, 9]],
  [4, 14, 'da"', say('say "a b" and'), [4, 12]],
  [4, 6, 'vi"d', say('say "" and "c"'), [4, 5]],
  [4, 6, 'yi"', doc, [4, 5]],
  [4, 6, 'yiwP', say('say "a  b" and "c"'), [4, 6]],
  [4, 0, 'y}P', [...doc.slice(0, 5), ...doc.slice(4)], [4, 0]],
  [4, 0, 'd}', [...doc.slice(0, 4), ...doc.slice(5)], [4, 0]],
  [4, 4, 'd}', say('say '), [4, 3]],
];

test('tags, quotes and paragraphs end as in Vim', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  for (const [line, ch, keys, text, [endLine, endCh]] of CASES) {
    const name = `${keys} from ${line},${ch}`;
    const frames = await page.evaluate(
      ([setup, k]) => (window as any).record(setup, k),
      [{ text: doc, start: { line, ch }, editable: true }, parseKeys(keys)] as const,
    );
    expect.soft(frames.at(-1).text, name).toEqual(text);
    expect.soft(frames.at(-1).cursor, name).toEqual({ line: endLine, ch: endCh });
  }
});
