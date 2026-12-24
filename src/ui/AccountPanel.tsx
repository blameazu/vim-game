import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../core/cloud';
import { strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { focusIt } from './focus';
import { PageLink, type Go } from './NavBar';
import { forgetsAfterAWeek } from './install';
import type { Cloud } from './useCloud';

const t = strings.account;
const p = pageStrings.privacy;

const errorCode = (e: unknown) => (e instanceof ApiError && t.errors[e.code] ? e.code : 'server');

type Form = 'in' | 'up' | 'forgot';

/** Sign in, sign up, recover; when signed in: sync state, sign out, change password, delete. */
export function AccountPanel({ cloud, go, done }: { cloud: Cloud; go: Go; done: number }) {
  // Who was here before signs in again; a new player with something to keep creates an account.
  const [form, setForm] = useState<Form>(cloud.last || done === 0 ? 'in' : 'up');
  const [username, setUsername] = useState(cloud.last?.username ?? '');
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [open, setOpen] = useState<'password' | 'code' | 'delete' | null>(null);
  const [newPassword, setNewPassword] = useState('');
  /** The form was sent from here: its answer replaces it, and takes the focus. */
  const [sent, setSent] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(null);
    opener.current?.focus();
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setPassword('');
      setNewPassword('');
      setCode('');
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSent(true);
    void run(async () => {
      if (form === 'in') await cloud.signIn(username, password);
      else if (form === 'up') newCode(await cloud.signUp(username, password));
      else newCode(await cloud.recover(username, code, password));
    });
  };

  const newCode = (c: string) => {
    setCopied(null);
    setRecovery(c);
  };
  const toggle = (o: 'password' | 'code' | 'delete', from: HTMLButtonElement) => {
    opener.current = from;
    setOpen(open === o ? null : o);
    setError(null);
  };
  const showPassword = (
    <label className="check">
      <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} data-testid="show-password" />
      {t.showPassword}
    </label>
  );
  const type = visible ? 'text' : 'password';

  return (
    <section className="panel account" aria-labelledby="account-h" data-testid="account">
      <h2 id="account-h" className="panel-title">
        {t.heading}
      </h2>

      {recovery && (
        <div className="recovery" role="alert" tabIndex={-1} ref={focusIt} data-testid="recovery">
          <p>
            <strong>{t.recoveryTitle}</strong>
          </p>
          <p className="recovery-code" data-testid="recovery-code">
            <code>{recovery}</code>
          </p>
          <p className="small">{t.recoveryHelp}</p>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                void (async () => {
                  try {
                    await navigator.clipboard.writeText(recovery);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                })();
              }}
              data-testid="recovery-copy"
            >
              {t.copyCode}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setRecovery(null)} data-testid="recovery-done">
              {t.recoveryDone}
            </button>
            <span role="status" className="dim small">
              {copied === null ? '' : copied ? t.codeCopied : t.codeCopyFailed}
            </span>
          </div>
        </div>
      )}

      {cloud.mixed ? (
        <div data-testid="mixed" tabIndex={-1} ref={focusIt}>
          <p>
            <strong>{t.mixedTitle(cloud.mixed.owner)}</strong>
          </p>
          <p>{t.mixed(cloud.mixed.done, cloud.mixed.rounds, cloud.mixed.owner, cloud.mixed.username)}</p>
          <div className="actions">
            <button type="button" className="btn" onClick={() => setError(cloud.choose(false) ? null : 'mixedFull')} data-testid="mixed-apart">
              {t.mixedApart}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setError(null);
                cloud.choose(true);
              }}
              data-testid="mixed-bring"
            >
              {t.mixedBring}
            </button>
          </div>
          <p className="dim small">{t.mixedNote(cloud.mixed.owner)}</p>
        </div>
      ) : cloud.account ? (
        <>
          <p data-testid="signed-in" tabIndex={-1} ref={sent && !recovery ? focusIt : undefined}>{t.signedIn(cloud.account.username)}</p>
          <p className={cloud.status === 'offline' || cloud.status === 'error' ? 'form-error small' : 'dim small'} role="status" data-testid="sync-status">
            {t.status[cloud.status] || t.autoSync}
            {cloud.status === 'ok' && done > 0 && t.safe(done)}
          </p>
          <p className="dim small">{t.local}</p>
          <div className="actions">
            <button type="button" className="btn" onClick={(e) => toggle('password', e.currentTarget)} aria-expanded={open === 'password'}>
              {t.changePassword}
            </button>
            <button type="button" className="btn" onClick={(e) => toggle('code', e.currentTarget)} aria-expanded={open === 'code'} data-testid="new-code">
              {t.newCode}
            </button>
            <button type="button" className="btn" onClick={() => void cloud.signOut()} data-testid="sign-out">
              {t.signOut}
            </button>
            <button type="button" className="btn btn-danger" onClick={(e) => toggle('delete', e.currentTarget)} aria-expanded={open === 'delete'} data-testid="delete-account">
              {t.deleteAccount}
            </button>
          </div>
          {open && (
            <form
              className="account-form"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  if (open === 'password') await cloud.changePassword(password, newPassword);
                  else if (open === 'code') newCode(await cloud.newRecovery(password));
                  else await cloud.deleteAccount(password);
                  close();
                });
              }}
            >
              {open === 'delete' && <p className="small">{t.deleteHelp}</p>}
              {open === 'code' && <p className="small">{t.newCodeHelp}</p>}
              <label>
                {t.password}
                <input type={type} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required data-testid="confirm-password" />
              </label>
              {open === 'password' && (
                <label>
                  {t.newPassword}
                  <input type={type} autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                </label>
              )}
              {showPassword}
              <div className="actions">
                <button type="submit" className={open === 'delete' ? 'btn btn-danger' : 'btn btn-primary'} disabled={busy} data-testid="account-confirm">
                  {busy ? t.working : open === 'delete' ? t.deleteYes : open === 'code' ? t.newCodeYes : t.save}
                </button>
                <button type="button" className="btn" onClick={close}>
                  {t.cancel}
                </button>
              </div>
            </form>
          )}
        </>
      ) : (
        <>
          {cloud.last?.expired && (
            <p role="status" data-testid="account-expired">
              {t.expired(cloud.last.username)}
            </p>
          )}
          {!cloud.last && <p data-testid="account-intro">{done > 0 ? t.introDone(done) + (forgetsAfterAWeek() ? ` ${t.ask.safari}` : '') : t.intro}</p>}
          <div className="segmented" role="group" aria-label={t.heading}>
            {(['in', 'up', 'forgot'] as const).map((f) => (
              <button
                key={f}
                type="button"
                className="btn"
                aria-pressed={form === f}
                onClick={() => {
                  setForm(f);
                  setError(null);
                }}
                data-testid={`account-tab-${f}`}
              >
                {f === 'in' ? t.signIn : f === 'up' ? t.signUp : t.forgot}
              </button>
            ))}
          </div>
          <form className="account-form" onSubmit={submit}>
            <label>
              {t.username}
              <input
                autoComplete="username"
                autoCapitalize="off"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                required
                data-testid="account-username"
                {...(form === 'up' ? { pattern: '[A-Za-z0-9_]{3,20}', 'aria-describedby': 'username-help' } : {})}
              />
              {form === 'up' && (
                <span id="username-help" className="dim small">
                  {t.usernameHelp}
                </span>
              )}
            </label>
            {form === 'forgot' && <p className="small">{t.forgotHelp}</p>}
            {form === 'forgot' && (
              <label>
                {t.recoveryCode}
                <input autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} required data-testid="account-code" />
              </label>
            )}
            <label>
              {form === 'forgot' ? t.newPassword : t.password}
              <input
                type={type}
                autoComplete={form === 'in' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                data-testid="account-password"
                {...(form === 'in' ? {} : { minLength: 8, 'aria-describedby': 'password-help' })}
              />
              {form !== 'in' && (
                <span id="password-help" className="dim small">
                  {t.passwordHelp}
                </span>
              )}
            </label>
            {showPassword}
            <div className="actions">
              <button type="submit" className="btn btn-primary" disabled={busy} data-testid="account-submit">
                {busy ? t.working : t.send[form]}
              </button>
            </div>
          </form>
        </>
      )}
      {error && (
        <p className="form-error" role="alert" data-testid="account-error">
          {error === 'mixedFull' ? t.mixedFull : error === 'badLogin' && cloud.account ? t.errors.badPassword : t.errors[error]}
        </p>
      )}
      {!cloud.account && !cloud.mixed && (error === 'badLogin' || form === 'forgot') && (
        <div className="small" data-testid="account-help">
          <p>
            {t.forgotName}{' '}
            <PageLink to={{ name: 'leaderboard' }} go={go} current={false} testId="account-names" className="text-link">
              {t.toLeaderboard}
            </PageLink>
          </p>
          {form === 'forgot' && <p>{t.lostCode}</p>}
        </div>
      )}
      {cloud.notice && !error && (
        <p className="dim small" role="status" data-testid="account-notice">
          {cloud.notice}
        </p>
      )}
      <details className="small" data-testid="account-privacy">
        <summary>{p.heading}</summary>
        <ul>
          {p.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{p.remove}</p>
        <p>{p.without}</p>
      </details>
    </section>
  );
}
