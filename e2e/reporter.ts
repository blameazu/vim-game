import { appendFileSync } from 'node:fs';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { UNCAUGHT } from './uncaught';

/**
 * What a second try may hide (stage 147). In CI a test that fails gets one more try, because a machine there can be slow.
 * When it then passes, the run says so where people look. But when the game itself broke on the first try, the run fails:
 * a level that stopped now and then went out in three releases, each time as "1 flaky" in a log nobody read.
 */
export default class SecondTries implements Reporter {
  private lucky: { test: TestCase; first: TestResult }[] = [];
  private missing = 0;

  onBegin(_config: FullConfig, suite: Suite) {
    // Set by scripts/e2e-share.ts: a test that its list names and Playwright does not find would run nowhere.
    this.missing = Math.max(0, Number(process.env.E2E_EXPECTED ?? 0) - suite.allTests().length);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.retry > 0 && result.status === 'passed' && test.results[0]) this.lucky.push({ test, first: test.results[0] });
  }

  onEnd(): Promise<{ status?: FullResult['status'] } | undefined> {
    if (this.missing) {
      console.log(`::error::${this.missing} tests of this share were not found (scripts/e2e-share.ts).`);
      return Promise.resolve({ status: 'failed' });
    }
    let broke = false;
    for (const { test, first } of this.lucky) {
      const why = first.errors.map((e) => e.message ?? '').join('\n').replace(/\x1b\[[0-9;]*m/g, '');
      const game = why.includes(UNCAUGHT);
      broke ||= game;
      const line = `${game ? 'The game broke on the first try' : 'Passed only on the second try'}: ${test.location.file.replace(/.*[\\/]/, '')}:${test.location.line} ${test.title}`;
      console.log(`::${game ? 'error' : 'warning'}::${line}`);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${line}\n\n\`\`\`\n${why.slice(0, 1500)}\n\`\`\`\n`);
    }
    return Promise.resolve(broke ? { status: 'failed' } : undefined);
  }
}
