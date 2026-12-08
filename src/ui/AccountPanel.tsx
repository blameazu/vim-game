import { useState, type FormEvent } from 'react';
import { ApiError } from '../core/cloud';
import { strings } from '../i18n';
import type { Cloud } from './useCloud';

const t = strings.account;

const errorText = (e: unknown) => {
  const code = e instanceof ApiError ? e.code : 'server';
  return t.errors[code] ?? t.errors.server!;
};

type Form = 'in' | 'up' | 'forgot';

/** Sign in, sign up, recover; when signed in: sync state, sign out, change password, delete. */
export function AccountPanel({ cloud }: { cloud: Cloud }) {
  const [form, setForm] = useState<Form>('in');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [open, setOpen] = useState<'password' | 'delete' | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setPassword('');
      setNewPassword('');
      setCode('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (form === 'in') await cloud.signIn(username, password);
      else if (form === 'up') setRecovery(await cloud.signUp(username, password));
      else setRecovery(await cloud.recover(username, code, password));
    });
  };

  return (
    <section className="panel account" aria-labelledby="account-h" data-testid="account">
      <h2 id="account-h" className="panel-title">
        {t.heading}
      </h2>

      {recovery && (
        <div className="recovery" role="alert" data-testid="recovery">
          <p>
            <strong>{t.recoveryTitle}</strong>
          </p>
          <p className="recovery-code" data-testid="recovery-code">
            <code>{recovery}</code>
          </p>
          <p className="small">{t.recoveryHelp}</p>
          <button type="button" className="btn btn-primary" onClick={() => setRecovery(null)} data-testid="recovery-done">
            {t.recoveryDone}
          </button>
        </div>
      )}

      {cloud.account ? (
        <>
          <p data-testid="signed-in">{t.signedIn(cloud.account.username)}</p>
          <p className="dim small" role="status" data-testid="sync-status">
            {t.status[cloud.status]}
          </p>
          <div className="actions">
            <button type="button" className="btn" onClick={cloud.sync} disabled={cloud.status === 'syncing'} data-testid="sync-now">
              {t.syncNow}
            </button>
            <button type="button" className="btn" onClick={() => setOpen(open === 'password' ? null : 'password')} aria-expanded={open === 'password'}>
              {t.changePassword}
            </button>
            <button type="button" className="btn" onClick={() => void cloud.signOut()} data-testid="sign-out">
              {t.signOut}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => setOpen(open === 'delete' ? null : 'delete')} aria-expanded={open === 'delete'} data-testid="delete-account">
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
                  else await cloud.deleteAccount(password);
                  setOpen(null);
                });
              }}
            >
              {open === 'delete' && <p className="small">{t.deleteHelp}</p>}
              <label>
                {t.password}
                <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required data-testid="confirm-password" />
              </label>
              {open === 'password' && (
                <label>
                  {t.newPassword}
                  <input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                </label>
              )}
              <div className="actions">
                <button type="submit" className={open === 'delete' ? 'btn btn-danger' : 'btn btn-primary'} disabled={busy} data-testid="account-confirm">
                  {busy ? t.working : open === 'delete' ? t.deleteYes : t.save}
                </button>
                <button type="button" className="btn" onClick={() => setOpen(null)}>
                  {t.cancel}
                </button>
              </div>
            </form>
          )}
        </>
      ) : (
        <>
          <p className="dim small">{t.intro}</p>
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
                onChange={(e) => setUsername(e.target.value)}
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
            {form === 'forgot' && (
              <label>
                {t.recoveryCode}
                <input autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} required data-testid="account-code" />
              </label>
            )}
            <label>
              {form === 'forgot' ? t.newPassword : t.password}
              <input
                type="password"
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
          {error}
        </p>
      )}
      {cloud.notice && !error && (
        <p className="dim small" role="status" data-testid="account-notice">
          {cloud.notice}
        </p>
      )}
    </section>
  );
}
