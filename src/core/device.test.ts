import { afterEach, describe, expect, it, vi } from 'vitest';

/** The module reads the browser once, so each case loads it anew. */
async function on(screen: { coarse: boolean; fine: boolean }) {
  vi.resetModules();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse') ? screen.coarse : screen.fine }));
  const device = await import('./device');
  const target = new EventTarget();
  device.watchForKeyboard(target as Window);
  const press = (code: string) => target.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  return { ...device, press };
}
afterEach(() => vi.unstubAllGlobals());

describe('a touch screen and its keyboard', () => {
  it('needs a keyboard until a physical key is pressed', async () => {
    const d = await on({ coarse: true, fine: false });
    const found = vi.fn();
    d.onKeyboardFound(found);
    d.press('');
    d.press('Unidentified');
    expect(d.needsKeyboard()).toBe(true);
    d.press('KeyJ');
    d.press('KeyK');
    expect(d.needsKeyboard()).toBe(false);
    expect(found).toHaveBeenCalledTimes(1);
  });

  it('never asks where there is a mouse', async () => {
    expect((await on({ coarse: false, fine: true })).needsKeyboard()).toBe(false);
    expect((await on({ coarse: true, fine: true })).needsKeyboard()).toBe(false);
  });
});
