import type { ReactNode } from 'react';
import { strings } from '../i18n';
import { pathOf, type Screen } from './routes';

const BASE = import.meta.env.BASE_URL ?? '/';
const t = strings.nav;

type Go = (s: Screen) => void;

const ITEMS = [
  { name: 'select', label: () => t.levels },
  { name: 'map', label: () => t.map },
  { name: 'leaderboard', label: () => t.leaderboard },
  { name: 'profile', label: () => t.profile },
] as const;

/**
 * Links to the main pages. Real links (they open in a new tab with a middle
 * click); a plain click changes the page without reloading.
 * `account`: the signed-in name, null when signed out, undefined without a server.
 */
export function NavBar({ current, go, account }: { current: Screen['name']; go: Go; account: string | null | undefined }) {
  return (
    <nav className="nav" aria-label={t.label}>
      {ITEMS.filter((i) => i.name !== 'leaderboard' || account !== undefined).map((i) => {
        const screen = { name: i.name } as Screen;
        const active = current === i.name || (i.name === 'select' && current !== 'map' && current !== 'leaderboard' && current !== 'profile');
        return (
          <a
            key={i.name}
            href={BASE + pathOf(screen)}
            className="nav-link"
            aria-current={active ? 'page' : undefined}
            data-testid={`nav-${i.name}`}
            onClick={(e) => {
              if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              go(screen);
            }}
          >
            {i.name === 'profile' && account ? account : i.label()}
          </a>
        );
      })}
    </nav>
  );
}

/** The player's page: account, sync and the feedback form. */
export function ProfileScreen({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <main className="profile" data-testid="profile">
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onBack}>
          ← {strings.game.levels}
        </button>
        <h1 className="game-title">{strings.profile.heading}</h1>
      </header>
      {children}
    </main>
  );
}
