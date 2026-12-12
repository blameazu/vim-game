import { test, expect } from './fixtures';
import { ALL_LEVELS, LEVELS } from '../src/levels';
import { coach } from '../src/core/coach';
import { naiveEditPath } from '../src/core/naive';
import { learnedCommands, topicCommands } from '../src/core/progress';
import { splitCommands } from '../src/core/commands';
import { textEquals } from '../src/core/goals';
import { en } from '../src/i18n/en';
import { coachWhy } from '../src/ui/coachText';
import type { EditLevel, Level } from '../src/core/types';

function learnedFor(l: Level): Set<string> {
  const i = LEVELS.indexOf(l);
  const learned = learnedCommands(LEVELS, i >= 0 ? i : LEVELS.findIndex((x) => x.id === l.unlockAfter));
  return new Set(l.allowed.filter((c) => learned.has(c)));
}

// A beginner who edits with only h j k l, x and i plays every edit level (in the real editor).
// The coach must name a command from the recommended path that they did not use, and stay short.
test('coach on a plain x and i path, every edit level', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const report: string[] = [];
  let checked = 0;
  for (const level of ALL_LEVELS) {
    if (level.kind !== 'edit') continue;
    const keys = naiveEditPath(level as EditLevel);
    if (!keys || keys.length <= level.recommended.keys.length) continue;
    const setup = () => ({ text: level.text, start: level.start, editable: true, ...(level.undoFrom ? { undoFrom: level.undoFrom } : {}) });
    const [player, better] = await page.evaluate(
      ([s, k1, k2]) => [(window as any).record(s, k1), (window as any).record(s, k2)],
      [setup(), keys, level.recommended.keys] as const,
    );
    // The naive path really edits the text into the target.
    expect.soft(textEquals(player.at(-1).text, level.target), `${level.id}: the naive path ${keys.join('')} reaches the target`).toBe(true);
    const r = coach({
      level,
      learned: learnedFor(level),
      player: { keys, frames: player },
      better: { keys: level.recommended.keys, frames: better },
      bestLength: level.best.keys.length,
      bestProven: level.best.proven,
      topic: topicCommands(LEVELS, level),
    });
    const tip = r.tip;
    const text = `${en.coach.tip(tip)} ${coachWhy(tip, level.recommended.reason.en)}`;
    const missed = 'missed' in tip ? tip.missed : [];
    const own = new Set(splitCommands(level.recommended.keys).flatMap((c) => c.parts));
    checked++;
    report.push(`${level.id} [${keys.length} vs ${level.recommended.keys.length}] ${text}`);
    if (process.env.COACH_LOG) console.log(report.at(-1));
    expect.soft(['segment', 'habit', 'editLine', 'compare'], level.id).toContain(tip.kind);
    expect.soft(missed.length, `${level.id} names a missed command: ${text}`).toBeGreaterThan(0);
    for (const m of missed) expect.soft(own.has(m), `${level.id}: ${m} is in the recommended path`).toBe(true);
    expect.soft(text, level.id).not.toMatch(/undefined|NaN|``/);
    expect.soft(text.split(/[.!](\s|$)/).filter((x) => x.trim()).length, `${level.id}: ${text}`).toBeLessThanOrEqual(6);
  }
  await test.info().attach('coach texts', { body: report.join('\n') });
  expect(checked).toBeGreaterThanOrEqual(20);
});
