import type { MouseEvent, ReactNode } from 'react';
import { strings } from '../i18n';
import { pathOf, type Screen } from './routes';

const BASE = import.meta.env.BASE_URL ?? '/';
const t = strings.nav;

export type Go = (s: Screen) => void;

/** A real link (middle click opens a new tab); a plain click changes the page without reloading. */
export function PageLink({ to, go, current, testId, className, children }: { to: Screen; go: Go; current: boolean; testId: string; className: string; children: ReactNode }) {
  const onClick = (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(to);
  };
  return (
    <a href={BASE + pathOf(to)} className={className} aria-current={current ? 'page' : undefined} data-testid={testId} onClick={onClick}>
      {children}
    </a>
  );
}

/** Where accounts are: the settings tab. */
export const ACCOUNT_SCREEN: Screen = { name: 'profile', tab: 'settings' };

/**
 * The main pages: levels, the leaderboard (only with a server) and the player's page.
 * `account`: the signed-in name, null when signed out, undefined without a server.
 * `signInAgain`: the session ended on its own, so new progress is not in the account until the player signs in.
 */
export function NavBar({ current, go, account, signInAgain = false }: { current: Screen['name']; go: Go; account: string | null | undefined; signInAgain?: boolean }) {
  const page = current === 'leaderboard' || current === 'profile' ? current : 'select';
  return (
    <nav className="nav" aria-label={t.label}>
      <PageLink to={{ name: 'select' }} go={go} current={page === 'select'} testId="nav-select" className="nav-link">
        {t.levels}
      </PageLink>
      {account !== undefined && (
        <PageLink to={{ name: 'leaderboard' }} go={go} current={page === 'leaderboard'} testId="nav-leaderboard" className="nav-link">
          {t.leaderboard}
        </PageLink>
      )}
      <PageLink to={signInAgain ? ACCOUNT_SCREEN : { name: 'profile', tab: 'growth' }} go={go} current={page === 'profile'} testId="nav-profile" className="nav-link">
        <span className="nav-name">{account ?? (signInAgain ? t.signInAgain : t.profile)}</span>
      </PageLink>
    </nav>
  );
}
