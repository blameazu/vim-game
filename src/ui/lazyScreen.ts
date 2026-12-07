import { lazy, type ComponentType } from 'react';

const RELOADED = 'vim-path-coach/reloaded-for-update';

/**
 * React.lazy that survives an app update: after a new version is installed,
 * the old file names are gone, so loading a screen fails. Reload once to get
 * the new version; if that fails too, let the error boundary explain.
 */
export function lazyScreen<P>(load: () => Promise<ComponentType<P>>) {
  return lazy(async () => {
    try {
      const component = await load();
      sessionStorage.removeItem(RELOADED);
      return { default: component };
    } catch (err) {
      let first = false;
      try {
        first = !sessionStorage.getItem(RELOADED);
        sessionStorage.setItem(RELOADED, '1');
      } catch {
        // No sessionStorage: do not risk a reload loop.
      }
      if (first) {
        location.reload();
        return new Promise<never>(() => {});
      }
      throw err;
    }
  });
}
