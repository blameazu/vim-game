import { cheatSheet } from '../core/progress';
import type { LanguagePref, Look, Settings, TextSize } from '../core/settings';
import { finishedLevels } from '../core/scores';
import type { SaveData } from '../core/storage';
import { hasProgress } from '../core/whoPlayed';
import { strings } from '../i18n';
import { LEVELS } from '../levels/outline';
import { AccountPanel } from './AccountPanel';
import { CheatSheet } from './CheatSheet';
import { Dojo } from './Dojo';
import { FeedbackForm } from './FeedbackForm';
import { PageLink, type Go } from './NavBar';
import { PROFILE_TABS, type ProfileTab } from './routes';
import { RealVimLink } from './PageRows';
import { SettingsPanel } from './SettingsPanel';
import { StatsScreen } from './StatsScreen';
import { EndlessSpeed } from './EndlessSpeed';
import { sfx } from './sound';
import type { Cloud } from './useCloud';
import '../styles/10-profile.css';

export interface ProfilePageProps {
  tab: ProfileTab;
  go: Go;
  save: SaveData;
  today: string;
  look: Look;
  settings: Settings;
  cloud: Cloud;
  onSettings: (change: Partial<Settings>) => void;
  onTextSize: (size: TextSize) => void;
  onLanguage: (language: LanguagePref) => void;
  onStats: (on: boolean) => void;
  onReset: () => void;
  onBack: () => void;
  onPlay: (id: string) => void;
}

/** The player's page: growth (the old dojo), records (stats) and settings (account too). */
export function ProfilePage({ tab, go, save, today, look, settings, cloud, onSettings, onTextSize, onLanguage, onStats, onReset, onBack, onPlay }: ProfilePageProps) {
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
      {tab === 'growth' && <Dojo save={save} today={today} look={look} terminal={settings.terminal} onPlay={onPlay} canSignIn={cloud.enabled && !cloud.account} onLook={(l) => onSettings({ look: l })} onBack={onBack} />}
      {tab === 'records' && (
        <>
          <StatsScreen save={save} today={today} onPlay={onPlay} canSignIn={cloud.enabled && !cloud.account} />
          <EndlessSpeed go={go} />
          {hasProgress(save) && <CheatSheet entries={cheatSheet(LEVELS, save)} open />}
          <RealVimLink go={go} />
        </>
      )}
      {tab === 'settings' && (
        <SettingsPanel
          account={cloud.enabled ? <AccountPanel cloud={cloud} go={go} done={finishedLevels(save, LEVELS).length} /> : undefined}
          feedback={cloud.enabled ? <FeedbackForm cloud={cloud} /> : undefined}
          textSize={settings.textSize}
          onTextSize={onTextSize}
          language={settings.language}
          onLanguage={onLanguage}
          sound={settings.sound}
          onSound={(sound) => {
            onSettings({ sound });
            if (sound !== 'off') window.setTimeout(() => sfx.hit(0), 50);
          }}
          terminal={settings.terminal}
          onTerminal={(terminal) => onSettings({ terminal })}
          {...(cloud.enabled ? { stats: settings.stats, onStats } : {})}
          onReset={onReset}
        />
      )}
    </main>
  );
}
