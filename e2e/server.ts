import type { BrowserContext, Page } from '@playwright/test';
import { handle } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { BASE_URL } from './fixtures';

const API = 'http://api.test';

/** Answer the game's API calls with the real server code and an in-memory store. */
export async function serve(target: Page | BrowserContext, store: MemoryStore, state: { down: boolean; without?: string; trouble?: 'database' | 'limit' | null } = { down: false }) {
  await target.route(`${API}/**`, async (route) => {
    if (state.down) return route.abort('internetdisconnected');
    // The database takes no more queries today: the server answers every request with an error of its own.
    if (state.trouble === 'database') return route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': BASE_URL }, contentType: 'application/json', body: '{"error":"server"}' });
    // No more requests today: Cloudflare answers with a page the game may not read, which looks like no connection.
    if (state.trouble === 'limit') return route.abort('failed');
    const req = route.request();
    let body = req.postData();
    if (state.without && body && req.url().endsWith('/scores')) {
      // A server from before this level: it refuses a longer list of levels than its own, and does not know the play.
      if (JSON.parse(body).done?.includes(state.without)) return route.fulfill({ status: 400, headers: { 'Access-Control-Allow-Origin': BASE_URL }, contentType: 'application/json', body: '{"error":"badRequest"}' });
      body = body.replaceAll(state.without, 'not-known-yet');
    }
    const res = await handle(
      new Request(req.url(), { method: req.method(), headers: req.headers(), ...(body ? { body } : {}) }),
      store,
      { origins: [BASE_URL], iterations: 1000 },
    );
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers.entries()), body: res.status === 204 ? '' : await res.text() });
  });
}

export async function account(page: Page, form: 'in' | 'up' | 'forgot', username: string, password: string, code?: string) {
  await page.getByTestId(`account-tab-${form}`).click();
  await page.getByTestId('account-username').fill(username);
  if (code) await page.getByTestId('account-code').fill(code);
  await page.getByTestId('account-password').fill(password);
  await page.getByTestId('account-submit').click();
}
