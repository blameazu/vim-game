import { useState } from 'react';
import { pageStrings } from '../i18n/pages';

const t = pageStrings.share;

/** The daily result as plain text, with a copy button. */
export function ShareBox({ text, note = t.note }: { text: string; note?: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };
  return (
    <section className="panel" aria-labelledby="share-h" data-testid="share">
      <h2 id="share-h" className="panel-title">
        {t.heading}
      </h2>
      <pre className="share-text" data-testid="share-text" tabIndex={0}>
        {text}
      </pre>
      <div className="actions">
        <button type="button" className="btn" onClick={() => void copy()} data-testid="share-copy">
          {t.copy}
        </button>
        <span role="status" className="dim small">
          {status === 'copied' ? t.copied : status === 'failed' ? t.copyFailed : ''}
        </span>
      </div>
      <p className="dim small">{note}</p>
    </section>
  );
}
