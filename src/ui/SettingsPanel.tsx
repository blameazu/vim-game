import { useState, type ReactNode } from 'react';
import type { LanguagePref, SoundPref, TextSize } from '../core/settings';
import { pageStrings } from '../i18n/pages';
import { useInstall } from './install';

const t = pageStrings.settings;

export interface SettingsProps {
  /** The account form and the feedback form, when there is a server. */
  account?: ReactNode;
  feedback?: ReactNode;
  textSize: TextSize;
  onTextSize: (size: TextSize) => void;
  language: LanguagePref;
  onLanguage: (language: LanguagePref) => void;
  sound: SoundPref;
  onSound: (sound: SoundPref) => void;
  terminal: boolean;
  onTerminal: (on: boolean) => void;
  /** Anonymous stats; undefined when there is no server. */
  stats?: boolean | null;
  onStats?: (on: boolean) => void;
  onReset: () => void;
}

function Choice<T extends string>({ id, label, value, options, names, onChange }: { id: string; label: string; value: T; options: readonly T[]; names: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <div className="setting" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className="setting-name">
        {label}
      </span>
      <span className="segmented">
        {options.map((o) => (
          <button key={o} type="button" className="btn" aria-pressed={value === o} onClick={() => onChange(o)} data-testid={`${id}-${o}`} lang={id === 'language' && o !== 'auto' ? o : undefined}>
            {names[o]}
          </button>
        ))}
      </span>
    </div>
  );
}

export function SettingsPanel({ account, feedback, textSize, onTextSize, language, onLanguage, sound, onSound, terminal, onTerminal, stats, onStats, onReset }: SettingsProps) {
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  // The question replaces the button, so the focus goes back to it afterwards.
  const [asked, setAsked] = useState(false);
  const install = useInstall();
  return (
    <div className="settings" data-testid="settings">
      {account}

      <section className="block" aria-labelledby="display-h">
        <h2 id="display-h" className="block-title">
          {t.display}
        </h2>
        <Choice id="language" label={t.language} value={language} options={['auto', 'en', 'zh-TW'] as const} names={t.languages} onChange={onLanguage} />
        <Choice id="text-size" label={t.textSize} value={textSize} options={['s', 'm', 'l'] as const} names={t.sizes} onChange={onTextSize} />
        <Choice id="sound" label={t.sound} value={sound} options={['off', 'effects', 'all'] as const} names={t.sounds} onChange={onSound} />
        <label className="setting">
          <span className="setting-name">{t.terminal}</span>
          <span>
            <input type="checkbox" checked={terminal} onChange={(e) => onTerminal(e.target.checked)} data-testid="terminal-mode" /> {t.terminalHelp}
          </span>
        </label>
        {stats !== undefined && onStats && (
          <label className="setting">
            <span className="setting-name">{t.stats}</span>
            <span>
              <input type="checkbox" checked={stats === true} onChange={(e) => onStats(e.target.checked)} data-testid="stats-setting" /> {pageStrings.anonStats.what}
            </span>
          </label>
        )}
        {navigator.serviceWorker?.controller && (
          <div className="setting" data-testid="offline-ready">
            <span className="setting-name">{t.offline}</span>
            <span>
              {t.offlineReady}{' '}
              {install && (
                <button type="button" className="btn" onClick={install} data-testid="install">
                  {t.install}
                </button>
              )}
            </span>
          </div>
        )}
      </section>

      {feedback}

      <section className="block" aria-labelledby="reset-h">
        <h2 id="reset-h" className="block-title">
          {t.reset}
        </h2>
        <p className="dim small">{t.resetHelp}</p>
        {!confirm ? (
          <button type="button" className="btn btn-danger" onClick={() => (setConfirm(true), setAsked(true))} autoFocus={asked} data-testid="reset">
            {t.reset}
          </button>
        ) : (
          <div className="confirm" role="alertdialog" aria-labelledby="confirm-text" data-testid="confirm">
            <p id="confirm-text">{t.resetConfirm}</p>
            <div className="actions">
              <button
                type="button"
                className="btn btn-danger"
                data-testid="confirm-yes"
                onClick={() => {
                  onReset();
                  setConfirm(false);
                  setDone(true);
                }}
              >
                {t.resetYes}
              </button>
              <button type="button" className="btn" onClick={() => setConfirm(false)} autoFocus>
                {t.cancel}
              </button>
            </div>
          </div>
        )}
        {done && (
          <p className="dim" role="status">
            {t.resetDone}
          </p>
        )}
      </section>
    </div>
  );
}
