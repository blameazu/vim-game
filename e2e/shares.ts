/** Splits the browser tests over machines by how long they take (stage 147). Playwright's own --shard goes by their number. */

/** Tests that are not in the list of times: new ones, and the short ones that it leaves out. */
export const USUAL_SECONDS = 2;

export const needsFirefox = (test: string) => test.startsWith('[firefox]');

/**
 * The tests of each machine. Every test is in exactly one share, whatever the times say: old times only make the
 * machines finish further apart. All of Firefox goes to the first one, so the others need not install it.
 */
export function shares(tests: readonly string[], seconds: Readonly<Record<string, number>>, machines: number): string[][] {
  const time = (t: string) => seconds[t] ?? USUAL_SECONDS;
  const found = Array.from({ length: machines }, () => ({ tests: [] as string[], total: 0 }));
  const give = (share: (typeof found)[number], t: string) => {
    share.tests.push(t);
    share.total += time(t);
  };
  for (const t of tests.filter(needsFirefox)) give(found[0]!, t);
  const rest = tests.filter((t) => !needsFirefox(t)).sort((a, b) => time(b) - time(a) || (a < b ? -1 : 1));
  for (const t of rest) give(found.reduce((least, s) => (s.total < least.total ? s : least)), t);
  return found.map((s) => s.tests);
}

/** "✓  12 [chromium] › e2e/a.spec.ts:41:1 › title (3.2s)" as [test, seconds]: the lines of Playwright's list, also with a time stamp before them. */
export function timesIn(log: string): [string, number][] {
  return [...log.matchAll(/✓ +\d+ (\[\w+\]) › (?:e2e\/)?([^:]+\.spec\.ts):\d+:\d+ › (.+?)(?: \(retry #\d+\))? \(([\d.]+)(ms|s|m)\)\s*$/gm)].map((m) => [
    `${m[1]} › ${m[2]} › ${m[3]}`,
    Number(m[4]) * { ms: 0.001, s: 1, m: 60 }[m[5] as 'ms' | 's' | 'm'],
  ]);
}

/** "  [chromium] › a.spec.ts:41:1 › title" of `playwright test --list`, without the place in the file, which moves with every edit. */
export const testsIn = (list: string): string[] => [...list.matchAll(/^ +(\[\w+\] › [^:]+\.spec\.ts):\d+:\d+( › .+)$/gm)].map((m) => m[1]! + m[2]!);
