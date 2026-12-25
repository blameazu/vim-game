/**
 * After a new typeface (src/fonts/faces.ts) or a new first home, against the running game (npm run dev):
 *   npx vite-node scripts/fonts.ts [address]
 * It plays the first levels as a new player who reads Chinese, writes the characters they see to src/fonts/first.json
 * (cut.ts puts them in small files of their own), and tells how wide each typeface's English is next to Arial.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { charsOf, isHan } from '../src/fonts/cut';
import { FACES } from '../src/fonts/faces';
import { LEVELS } from '../src/levels';

const HOW_MANY = 8;
const PRESS: Record<string, string> = { '<Esc>': 'Escape', '<CR>': 'Enter', '<Space>': 'Space', '<BS>': 'Backspace' };
const base = process.argv[2] ?? 'http://localhost:5173/';

const browser = await chromium.launch();
const page = await browser.newPage({ locale: 'zh-TW', viewport: { width: 1280, height: 800 } });
const read = async () => [...charsOf(await page.locator('body').innerText())].filter(isHan);

await page.goto(base);
await page.locator('main').waitFor();
await page.waitForTimeout(1000);
const home = new Set(await read());

const start = new Set<string>();
const note = async () => (await read()).forEach((c) => home.has(c) || start.add(c));
await page.keyboard.press('Enter');
for (const level of LEVELS.slice(0, HOW_MANY)) {
  await page.waitForURL(`**/levels/${level.id}`);
  await page.locator('.cm-content').waitFor();
  await page.waitForTimeout(700);
  await note();
  for (const key of level.recommended.keys) {
    await page.keyboard.press(PRESS[key] ?? key);
    await note();
  }
  await page.getByTestId('result').waitFor();
  await page.waitForTimeout(1500);
  await note();
  await page.keyboard.press('Enter');
}
writeFileSync('src/fonts/first.json', `${JSON.stringify({ home: [...home].sort().join(''), start: [...start].sort().join('') }, null, 2)}\n`);
console.log(`home: ${home.size} characters, the first ${HOW_MANY} levels: ${start.size} more`);

for (const { family, weight } of FACES) {
  const percent = await page.evaluate(async ([font, bold]) => {
    const text = 'Move the cursor to the target with as few keys as you can. Path Coach shows a shorter way, and why it works.';
    const context = document.createElement('canvas').getContext('2d')!;
    const width = (name: string) => {
      context.font = `${bold} 100px ${name}`;
      return context.measureText(text).width;
    };
    await document.fonts.load(`${bold} 100px '${font}'`, text);
    return (100 * width(`'${font}'`)) / width("Arial, 'Liberation Sans'");
  }, [family, weight?.split(' ')[0] ?? '400'] as const);
  console.log(`${family} ${weight ?? ''}: widthOfArial ${percent.toFixed(1)}`);
}
await browser.close();
