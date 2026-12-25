import { useState } from 'react';
import { ApiError } from '../core/cloud';
import { locale } from '../i18n';
import { pageStrings } from '../i18n/pages';
import type { Cloud } from './useCloud';
import '../styles/10-profile.css';

const t = pageStrings.feedback;
const MAX = 2000;

/** The in-game feedback form: a kind, a message, and the level it is about. */
export function FeedbackForm({ cloud, level }: { cloud: Cloud; level?: string }) {
  const [kind, setKind] = useState('bug');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  if (!cloud.enabled) return null;

  return (
    <details className="panel feedback" data-testid="feedback">
      <summary className="panel-title">{t.heading}</summary>
      {sent ? (
        <p role="status" data-testid="feedback-sent">
          {t.sent}
        </p>
      ) : (
        <form
          className="account-form"
          onSubmit={(e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            cloud.api
              .feedback(cloud.account?.token, { kind, message, lang: locale, ...(level ? { level } : {}) })
              .then(
                () => {
                  setSent(true);
                  setMessage('');
                },
                (err) => setError(t.errors[err instanceof ApiError ? err.code : 'server'] ?? t.errors.server!),
              )
              .finally(() => setBusy(false));
          }}
        >
          <p className="dim small">{t.intro}</p>
          <fieldset className="feedback-kinds">
            <legend>{t.kindLabel}</legend>
            {(['bug', 'idea', 'other'] as const).map((k) => (
              <label key={k}>
                <input type="radio" name="feedback-kind" value={k} checked={kind === k} onChange={() => setKind(k)} data-testid={`feedback-kind-${k}`} /> {t.kinds[k]}
              </label>
            ))}
          </fieldset>
          <label>
            {t.message}
            <textarea
              rows={4}
              maxLength={MAX}
              placeholder={t.placeholder}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              data-testid="feedback-message"
            />
          </label>
          <p className="dim small">
            {message.length} / {MAX} · {t.privacy}
          </p>
          <div className="actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !message.trim()} data-testid="feedback-send">
              {t.send}
            </button>
          </div>
          {error && (
            <p className="form-error" role="alert" data-testid="feedback-error">
              {error}
            </p>
          )}
        </form>
      )}
    </details>
  );
}
