import { test, expect } from './fixtures';
import { parseKeys } from '../src/core/keys';
import { ALL_LEVELS, LEVELS } from '../src/levels';
import { coach } from '../src/core/coach';
import { naiveEditPath } from '../src/core/naive';
import { learnedCommands, topicCommands } from '../src/core/progress';
import { splitCommands } from '../src/core/commands';
import { textEquals } from '../src/core/goals';
import { enPages } from '../src/i18n/en-pages';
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
    const setup = () => ({ text: level.text, start: level.start, editable: true, ...(level.undoFrom ? { undoFrom: level.undoFrom } : {}), ...(level.history ? { history: level.history } : {}), ...(level.before ? { before: level.before } : {}), ...(level.clipboard !== undefined ? { clipboard: level.clipboard } : {}) });
    const [player, better] = await page.evaluate(
      ([s1, s2, k1, k2]) => [(window as any).record(s1, k1), (window as any).record(s2, k2)],
      // The naive path counts its steps from the start, without the column that keys before it would leave for j and k.
      [{ ...setup(), before: undefined }, setup(), keys, level.recommended.keys] as const,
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
    const text = `${enPages.coach.tip(tip)} ${coachWhy(tip, level.recommended.reason.en)}`;
    const missed = 'missed' in tip ? tip.missed : [];
    const own = new Set(splitCommands(level.recommended.keys).flatMap((c) => c.parts));
    checked++;
    report.push(`${level.id} [${keys.length} vs ${level.recommended.keys.length}] ${text}`);
    if (process.env.COACH_LOG) console.log(report.at(-1));
    expect.soft(['segment', 'habit', 'editLine', 'compare'], level.id).toContain(tip.kind);
    expect.soft(missed.length, `${level.id} names a missed command: ${text}`).toBeGreaterThan(0);
    for (const m of missed) expect.soft(own.has(m), `${level.id}: ${m} is in the recommended path`).toBe(true);
    // `` ci` `` is how code with a backtick in it is written.
    expect.soft(text.replace(/`` .+? ``/g, ''), level.id).not.toMatch(/undefined|NaN|``/);
    expect.soft(text.split(/[.!](\s|$)/).filter((x) => x.trim()).length, `${level.id}: ${text}`).toBeLessThanOrEqual(6);
  }
  await test.info().attach('coach texts', { body: report.join('\n') });
  expect(checked).toBeGreaterThanOrEqual(20);
});

// Stage 27: the habits that read the real editor's frames. Each suggestion must give the same
// text as the player's keys when typed into the real editor.
test('coach spots select-then-operate, early :wq and undone changes, and the suggestion edits the same', async ({ page }) => {
  await page.goto('/harness.html');
  await expect(page).toHaveTitle('harness ready');
  const base = ALL_LEVELS.find((l) => l.id === 'survive-x') as EditLevel;
  const text = ['one two three', 'alpha', 'beta', 'gamma', 'delta'];
  const learned = new Set(['h', 'j', 'k', 'l', 'e', 'f', 'G', 'gg', 'v', 'V', 'd', 'x', 'u', 'i', 'count', ':wq', '>']);
  const setup = { text, start: { line: 0, ch: 0 }, editable: true };
  const record = (keys: string[]) => page.evaluate(([s, k]) => (window as any).record(s, k), [setup, keys] as const);
  const run = async (player: string, better: string) => {
    const pk = parseKeys(player);
    const bk = parseKeys(better);
    const level: EditLevel = { ...base, text, start: setup.start, target: text, allowed: [...learned], recommended: { keys: bk, reason: base.recommended.reason } };
    const [pf, bf] = [await record(pk), await record(bk)];
    return { pf, tip: coach({ level, learned, player: { keys: pk, frames: pf }, better: { keys: bk, frames: bf }, bestLength: bk.length, bestProven: false, topic: new Set() }).tip };
  };
  const cases: [string, string][] = [
    ['Vjjd', 'd2j'],
    ['Vjjjjd', 'dG'],
    ['jjVkkd', 'd2k'],
    ['veed', 'd2e'],
    ['vfwd', 'dfw'],
    ['Vj>', '>j'],
  ];
  for (const [player, suggestion] of cases) {
    const { pf, tip } = await run(player, suggestion);
    expect.soft(tip, player).toMatchObject({ kind: 'habit', habit: 'visualOp', suggestion: parseKeys(suggestion) });
    // Same text in the real editor (after the same moves before the selection).
    const lead = player.match(/^[^vV]*/)![0];
    const after = await record(parseKeys(lead + suggestion));
    expect.soft(after.at(-1).text, `${player} vs ${lead}${suggestion}`).toEqual(pf.at(-1).text);
  }
  // A charwise selection across lines is not the same as d + j.
  expect.soft((await run('vjjd', 'dj')).tip).not.toMatchObject({ habit: 'visualOp' });

  const wq = await run(':wq<CR>x', 'x');
  expect.soft(wq.tip).toMatchObject({ habit: 'earlyWq', playerKeys: parseKeys(':wq<CR>') });
  // The way itself was the recommended one: the coach says so first.
  expect.soft((await run('xux', 'x')).tip).toMatchObject({ kind: 'slips', clean: 1, fixes: [{ key: 'u', count: 1 }] });
  const undo = await run('xuxl', 'x');
  expect.soft(undo.tip).toMatchObject({ habit: 'undone', playerKeys: ['x', 'u'] });
});
