import type { MouseEvent, ReactNode } from 'react';
import { strings } from '../i18n';
import { PROFILE_TABS, pathOf, type ProfileTab, type Screen } from './routes';

const BASE = import.meta.env.BASE_URL ?? '/';
const t = strings.nav;

type Go = (s: Screen) => void;

/** A real link (middle click opens a new tab); a plain click changes the page without reloading. */
function PageLink({ to, go, current, testId, className, children }: { to: Screen; go: Go; current: boolean; testId: string; className: string; children: ReactNode }) {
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

/**
 * The main pages: levels, the leaderboard (only with a server) and the player's page.
 * `account`: the signed-in name, null when signed out, undefined without a server.
 */
export function NavBar({ current, go, account }: { current: Screen['name']; go: Go; account: string | null | undefined }) {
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
      <PageLink to={{ name: 'profile', tab: 'growth' }} go={go} current={page === 'profile'} testId="nav-profile" className="nav-link">
        {account ?? t.profile}
      </PageLink>
    </nav>
  );
}

/** The player's page: growth (the old dojo), records (stats) and settings (account too). */
export function ProfileScreen({ tab, go, children }: { tab: ProfileTab; go: Go; children: ReactNode }) {
  return (
    <main className="profile" data-testid="profile">
      <h1 className="visually-hidden">{strings.profile.heading}</h1>
      <nav className="tabs" aria-label={strings.profile.heading}>
        {PROFILE_TABS.map((x) => (
          <PageLink key={x} to={{ name: 'profile', tab: x }} go={go} current={x === tab} testId={`profile-tab-${x}`} className="tab">
            {strings.profile.tabs[x]}
          </PageLink>
        ))}
      </nav>
      {children}
    </main>
  );
}
