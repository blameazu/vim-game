import { defineConfig, devices } from '@playwright/test';

// Several checkouts can run at once: give each its own port, or one tests the other's code.
const PORT = Number(process.env.E2E_PORT ?? 5199);
/** Production build (vite preview), for the offline test: the service worker only exists there. */
const PREVIEW_PORT = PORT - 1000;
/**
 * In CI the game is bundled first: the dev server sends every source file on its own, about 120 per page.
 * It is still a development build, so React's warnings reach the console, where every test looks for errors.
 */
const BUNDLED = 'npx vite build --mode development --outDir dist-e2e --emptyOutDir --minify false && npx vite preview --outDir dist-e2e';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // More parallel browsers made context teardown time out on a 16-thread Windows machine.
  workers: 4,
  // CI machines are slower and shared; one retry keeps a slow start from failing the deploy.
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  // The first page of a cold dev server, or a busy machine, takes longer than the default 5 s.
  expect: { timeout: 10_000 },
  // The second one makes a test that needed its second try known (e2e/reporter.ts).
  reporter: [['list'], ['./e2e/reporter.ts']],
  use: {
    // Like most players, and unlike the CI machines: not in UTC, by which the game counts its days.
    timezoneId: 'Asia/Taipei',
    baseURL: `http://localhost:${PORT}`,
    // Recording slows every test down. In CI only the retry of a failed test is recorded.
    trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
    // The first try has no recording there, and it may be the only one that fails.
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /(offline|update|fonts)\.spec/ },
    // Firefox delivers typed text and drops loading files differently; those tests run there too.
    // FIREFOX_ALL=1 runs nearly everything there: the accessibility checker crashes that browser.
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], launchOptions: { firefoxUserPrefs: { 'dom.events.testing.asyncClipboard': true } } },
      ...(process.env.FIREFOX_ALL ? { testIgnore: /(offline|fonts|a11y)\.spec/ } : { testMatch: /(typing|leaving)\.spec/ }),
    },
    { name: 'offline', use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PREVIEW_PORT}` }, testMatch: /(offline|update|fonts)\.spec/ },
  ],
  webServer: [
    {
      command: `${process.env.CI ? BUNDLED : 'npx vite'} --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      // Accounts and feedback talk to this address; e2e/cloud.spec answers it with the real server code.
      env: { VITE_API_URL: 'http://api.test', ...(process.env.CI ? { NODE_ENV: 'development', E2E_BUNDLE: '1' } : {}) },
      reuseExistingServer: !process.env.CI,
    },
    {
      // Always a fresh build, so the test never sees an old service worker list.
      command: `npx vite build && npx vite preview --port ${PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${PREVIEW_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
