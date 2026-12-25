import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { shares, testsIn, timesIn } from '../../e2e/shares';

const NAMES = Array.from({ length: 50 }, (_, i) => `[chromium] › a.spec.ts › test ${i}`);

it('gives every test to exactly one machine, whatever the times say', () => {
  const tests = [...NAMES, '[firefox] › typing.spec.ts › b', '[offline] › offline.spec.ts › c'];
  for (const times of <Record<string, number>[]>[{}, { [NAMES[3]!]: 500, 'a test that is gone': 9 }]) {
    const found = shares(tests, times, 8);
    expect(found).toHaveLength(8);
    expect(found.flat().sort()).toEqual([...tests].sort());
    expect(found.slice(1).flat().some((t) => t.startsWith('[firefox]'))).toBe(false);
  }
});

it('lets the machines finish at about the same time', () => {
  const times = Object.fromEntries(NAMES.map((n, i) => [n, 2 + (i % 13)]));
  const totals = shares(NAMES, times, 4).map((s) => s.reduce((n, t) => n + times[t]!, 0));
  expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(4);
});

it("reads Playwright's list and its log", () => {
  expect(testsIn('Listing tests:\n  [chromium] › a.spec.ts:15:1 › group › a level: 12:30 opens\nTotal: 1 test in 1 file\n')).toEqual(['[chromium] › a.spec.ts › group › a level: 12:30 opens']);
  expect(timesIn('2026-12-25T05:38:41.77Z   ✓  69 [chromium] › e2e/a.spec.ts:97:3 › every path (fast) finishes (retry #1) (1.5m)\n  ✘  2 [chromium] › e2e/a.spec.ts:1:1 › no (3s)\n')).toEqual([['[chromium] › a.spec.ts › every path (fast) finishes', 90]]);
});

it('knows times only of files that are there', () => {
  const times = JSON.parse(readFileSync('e2e/times.json', 'utf8')) as Record<string, number>;
  const files = new Set(readdirSync('e2e'));
  expect([...new Set(Object.keys(times).map((t) => t.split(' › ')[1]!))].filter((f) => !files.has(f))).toEqual([]);
});
