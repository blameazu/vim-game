import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { test, expect, openLevel, pressKeys, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { splitCommands } from '../src/core/commands';

/**
 * Plays every level badly: at each command of the recommended path it makes the mistakes real
 * learners make, and writes down what the player would read after every key. It takes about ten
 * minutes, so it only runs on request:
 *
 *   CLUMSY=1 npx playwright test clumsy-all --project=chromium
 *
 * Read test-results-clumsy/ch*.jsonl afterwards, one mistake per line. The test itself fails only on
 * what is never right: an error, a text that a refused key changed, or a mistake that u cannot take back.
 */
const LOG = 'test-results-clumsy';
test.skip(!process.env.CLUMSY, 'runs on request: CLUMSY=1');

const swapCase = (k: string) => (/^[a-z]$/.test(k) ? k.toUpperCase() : /^[A-Z]$/.test(k) ? k.toLowerCase() : k);
const FOREIGN = ['ArrowRight', 'Backspace', 'Delete', 'Home', 'End', 'PageDown', 'Enter', 'Space', 'Control+z', 'Control+s', 'Control+c', 'Control+f', 'Control+x', 'Control+a'];
const FOREIGN_INSERT = ['ArrowRight', 'Delete', 'Home', 'Control+z', 'Control+c', 'Control+x', 'Control+Backspace'];
const HABITS = [':q<CR>', ':q!<CR>', ':w<CR>', ':x<CR>', ':wq<CR>', 'ZZ'];

interface Seen {
  hint: string;
  mode: string;
  goal: string;
  text: string;
  at: number;
}

for (const chapter of [...new Set(LEVELS.map((l) => l.chapter))])
  test(`chapter ${chapter}`, async ({ page, errors }) => {
    test.setTimeout(1_200_000);
    mkdirSync(LOG, { recursive: true });
    const file = `${LOG}/ch${chapter}.jsonl`;
    writeFileSync(file, '');
    await unlockLevels(page, LEVELS.length);
    const see = () =>
      page.evaluate((): Seen | null => {
        const view = (window as any).__gameView;
        const read = (id: string) => document.querySelector(`[data-testid=${id}]`)?.textContent?.trim() ?? '';
        if (!document.querySelector('[data-testid=game]') || !view) return null;
        return { hint: read('hint'), mode: read('mode'), goal: read('goal-progress'), text: view.state.doc.toString(), at: view.state.selection.main.head };
      });

    for (const level of LEVELS.filter((l) => l.chapter === chapter)) {
      await openLevel(page, level.id);
      const path = level.recommended.keys;
      const result = page.getByTestId('result');

      /** Restart, play `before` well, then make the mistake key by key. */
      const make = async (kind: string, before: readonly string[], mistake: readonly string[]) => {
        await page.keyboard.press('F2');
        await expect(page.getByTestId('key-count')).toHaveText('0');
        await expect(page.locator('.cm-content')).toBeFocused();
        await pressKeys(page, before);
        await page.waitForTimeout(15);
        const start = await see();
        if (!start) return;
        const steps: unknown[] = [];
        for (const key of mistake) {
          await pressKeys(page, [key]);
          await page.waitForTimeout(15);
          const now = await see();
          if (!now || /complete/i.test(now.goal)) {
            steps.push([key, 'FINISHED']);
            break;
          }
          steps.push([key, now.hint, now.mode, now.goal, now.text !== start.text, now.at - start.at]);
          // Ctrl-A and Ctrl-X are Vim commands in the levels that teach them.
          const taught = level.allowed.includes(key.replace(/^Control\+(.)$/, '<C-$1>'));
          if (kind.startsWith('foreign') && !taught) expect.soft([now.text, now.at], `${level.id}: ${key} changes nothing`).toEqual([start.text, start.at]);
        }
        // Can the player get back? Esc and u, as often as it takes.
        let back: number | null = null;
        const inNormal = start.mode.includes('NORMAL');
        if (level.allowed.includes('u') && inNormal && steps.length > 0 && (steps.at(-1) as string[])[1] !== 'FINISHED') {
          await pressKeys(page, ['<Esc>', '<Esc>']);
          for (back = 0; back < 12 && (await see())?.text !== start.text; back++) await pressKeys(page, ['u']);
          const now = await see();
          // A mistake that holds a u of its own may take back what was right before it: that is what u does.
          if (now && !mistake.includes('u') && !(level.kind === 'edit' && (level.history || level.undoFrom))) expect.soft(now.text, `${level.id}: u takes back ${mistake.join('')} after ${before.join('')}`).toBe(start.text);
        }
        appendFileSync(file, JSON.stringify({ id: level.id, kind, at: before.length, mistake: mistake.join(''), steps, back, errors: errors.length }) + '\n');
        await page.waitForTimeout(5);
        if (await result.count()) await openLevel(page, level.id);
      };

      // No mistake at all: the hints along the way should not get in the way.
      await make('none', [], path);
      await openLevel(page, level.id);
      const commands = splitCommands(path);
      const seen = new Set<string>();
      for (const c of commands) {
        const name = c.parts.at(-1)!;
        if (seen.has(name)) continue;
        seen.add(name);
        const before = path.slice(0, c.from);
        const own = path.slice(c.from, c.to);
        const after = path.slice(c.to);
        const letter = own.findIndex((k) => swapCase(k) !== k);
        if (letter >= 0 && !own.includes(':')) await make('case', before, [...own.map((k, i) => (i === letter ? swapCase(k) : k)), ...after.slice(0, 2)]);
        await make('capslock', before, own.slice(0, 4).map(swapCase));
        await make('count', before, ['3', ...own.slice(0, 6)]);
        await make('twice', path.slice(0, c.to), own.slice(0, 6));
        if (/^([iaAIoOsSC]|cc)$/.test(name) || c.parts.includes('c')) {
          await make('forgotInsert', before, after.slice(0, 4));
          const esc = path.indexOf('<Esc>', c.to);
          if (esc > 0) await make('forgotEsc', path.slice(0, esc), [...(after.length > esc + 1 - c.to ? path.slice(esc + 1, esc + 4) : ['j']), '<Esc>', 'u', 'u', 'u']);
        }
        if (/^[/:]/.test(name)) {
          const enter = path.indexOf('<CR>', c.from);
          if (enter > 0) {
            await make('forgotEnter', path.slice(0, enter), ['<Esc>']);
            await make('typo', path.slice(0, enter), ['z', '<CR>', 'n']);
          }
        }
      }
      await make('undoStart', [], ['u', 'u']);
      await make('undoAll', path.slice(0, commands[Math.floor(commands.length / 2)]!.to), ['<Esc>', 'u', 'u', 'u', 'u']);
      for (const key of FOREIGN) await make('foreign', [], [key]);
      const insert = ['i', 'a', 'A', 'o'].find((k) => level.kind === 'edit' && level.allowed.includes(k));
      if (insert) for (const key of FOREIGN_INSERT) await make('foreignInsert', [insert, 'q'], [key]);
      for (const habit of HABITS) await make('habit', [], habit.match(/<CR>|./g)!);
    }
  });
