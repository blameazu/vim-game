import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadLocale, strings } from './i18n';
import { watchForKeyboard } from './core/device';
import { reloadOnceForUpdate, unlessLeaving } from './ui/reloadOnce';
import './styles.css';

// Before anything shows: a key pressed while the page loads counts.
watchForKeyboard();

// The language is loaded first: screens read their text when their module loads.
void loadLocale()
  .then((locale) => {
    document.documentElement.lang = locale === 'zh-TW' ? 'zh-Hant-TW' : 'en';
    return import('./App');
  })
  .then(({ App }) => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  })
  .catch(async (err: unknown) => {
    await unlessLeaving();
    // The app files could not load (usually an update): reload once, then explain.
    console.error('Vim Path Coach could not start:', err);
    if (reloadOnceForUpdate()) return;
    const p = document.createElement('p');
    p.className = 'notice';
    p.setAttribute('role', 'alert');
    p.textContent = `${strings.error.heading}. ${strings.error.body}`;
    document.getElementById('root')!.replaceChildren(p);
  });

// Offline play: the service worker exists only in production builds.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Offline mode is optional; the game still works online.
    });
  });
}
