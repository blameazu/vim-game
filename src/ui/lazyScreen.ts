import { lazy, type ComponentType } from 'react';
import { loadLevelText } from '../i18n';
import { storeForOffline } from './offline';
import { loadedOk, reloadOnceForUpdate, unlessLeaving } from './reloadOnce';

/**
 * React.lazy that survives an app update: reload once to get the new version;
 * if that fails too, let the error boundary explain.
 */
export function lazyScreen<P>(load: () => Promise<ComponentType<P>>) {
  return lazy(async () => {
    try {
      const [component] = await Promise.all([load(), loadLevelText()]);
      loadedOk();
      storeForOffline();
      return { default: component };
    } catch (err) {
      await unlessLeaving();
      if (reloadOnceForUpdate()) return new Promise<never>(() => {});
      throw err;
    }
  });
}
