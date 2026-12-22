import { test, expect, openLevel, pressKeys, unlockLevels } from './fixtures';
import { LEVELS } from '../src/levels';
import { parseKeys } from '../src/core/keys';

// Small ways the editor could differ from Vim, from the motion model or from the score check.

const open = async (page: Parameters<typeof openLevel>[0], id: string) => {
  await unlockLevels(page, LEVELS.findIndex((l) => l.id === id));
  await openLevel(page, id);
};

test('* pressed inside a word does not count a target at the start of that word', async ({ page }) => {
  await open(page, 'star');
  // On the first target's word, two letters in; * goes on to the second target.
  await pressKeys(page, parseKeys('jjj'));
  await expect(page.getByTestId('goal-progress')).toHaveText('Target 1 of 3');
  await pressKeys(page, ['*']);
  await expect(page.getByTestId('goal-progress')).toHaveText('Target 1 of 3');
  await pressKeys(page, parseKeys('nnn'));
  await expect(page.getByTestId('goal-progress')).toHaveText('Target 2 of 3');
});
