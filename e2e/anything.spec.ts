import { test } from '@playwright/test';
import { fuzzSite } from './siteFuzz';

/** A short run of the impatient person (stage 85). For a long one: SITE_SEEDS=100-200 SITE_STEPS=150. */
const [from, to] = (process.env.SITE_SEEDS ?? '1-4').split('-').map(Number);
const steps = Number(process.env.SITE_STEPS ?? 40);

for (let seed = from!; seed <= (to ?? from!); seed++)
  test(`random use of every screen, seed ${seed}`, async ({ browser }) => {
    test.setTimeout(60_000 + steps * 3000);
    await fuzzSite(browser, { seed, steps, ...(process.env.SITE_LOG ? { log: console.log } : {}) });
  });
