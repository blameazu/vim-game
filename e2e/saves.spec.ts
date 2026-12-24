import { test } from '@playwright/test';
import { fuzzSaves } from './saveFuzz';

/**
 * A short run of the random save test (stage 74). For a long one: SAVES_SEEDS=100-160 SAVES_STEPS=120, and
 * SAVES_OLD=<folder of an older build> to update devices halfway.
 */
const [from, to] = (process.env.SAVES_SEEDS ?? '1-3').split('-').map(Number);
const steps = Number(process.env.SAVES_STEPS ?? 25);

for (let seed = from!; seed <= (to ?? from!); seed++)
  test(`random steps keep everybody's progress, seed ${seed}`, async ({ browser }) => {
    test.setTimeout(60_000 + steps * 6000);
    await fuzzSaves(browser, { seed, steps, old: process.env.SAVES_OLD, ...(process.env.SAVES_LOG ? { log: console.log } : {}) });
  });
