/**
 * One machine's share of the browser tests, so that all machines finish at about the same time (stage 147):
 *   npx vite-node scripts/e2e-share.ts 3/8 [more for playwright test]
 *   npx vite-node scripts/e2e-share.ts times <log> ...   writes e2e/times.json from the logs of a run
 * The first share has everything that needs Firefox (.github/workflows/pages.yml installs it only there).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { needsFirefox, shares, testsIn, timesIn } from '../e2e/shares';

const TIMES = 'e2e/times.json';
const [what = '', ...rest] = process.argv.slice(2);

if (what === 'times') {
  const longest = new Map<string, number>();
  for (const file of rest) for (const [test, s] of timesIn(readFileSync(file, 'utf8'))) longest.set(test, Math.max(s, longest.get(test) ?? 0));
  if (!longest.size) throw new Error('No test in these logs.');
  // Only the ones worth knowing: the others count as a usual one.
  const kept = [...longest].filter(([, s]) => s >= 4).sort(([a], [b]) => (a < b ? -1 : 1)).map(([t, s]) => [t, Math.round(s)]);
  writeFileSync(TIMES, `${JSON.stringify(Object.fromEntries(kept), null, 1)}\n`);
  console.log(`${kept.length} of ${longest.size} tests take 4 seconds or more`);
  process.exit(0);
}

const [n, of] = what.split('/').map(Number);
if (!n || !of || n > of) throw new Error('Which share? For example 3/8.');

const shell = process.platform === 'win32';
const list = spawnSync('npx', ['playwright', 'test', '--list'], { encoding: 'utf8', shell });
const tests = testsIn(list.stdout);
const total = Number(/^Total: (\d+) test/m.exec(list.stdout)?.[1]);
// A test that is lost here would never run anywhere.
if (list.status !== 0 || !tests.length || tests.length !== total) throw new Error(`Playwright lists ${total} tests, ${tests.length} were understood.\n${list.stdout.slice(0, 2000)}\n${list.stderr}`);

const mine = shares(tests, JSON.parse(readFileSync(TIMES, 'utf8')) as Record<string, number>, of)[n - 1]!;
const file = join(mkdtempSync(join(tmpdir(), 'share-')), 'tests.txt');
writeFileSync(file, mine.join('\n'));
console.log(`share ${n} of ${of}: ${mine.length} of ${total} tests${mine.some(needsFirefox) ? ', with Firefox' : ''}`);
// vite-node says development, and the site built with that has no offline play and is a third larger.
const { NODE_ENV: _development, ...env } = process.env;
const run = spawnSync('npx', ['playwright', 'test', '--test-list', file, ...rest], { stdio: 'inherit', shell, env: { ...env, E2E_EXPECTED: String(mine.length) } });
process.exit(run.status ?? 1);
