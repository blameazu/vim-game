import { useRef, useState } from 'react';
import { prepareOwnText, type OwnText } from '../../core/ownText';
import { t } from './shared';

/**
 * Where the player pastes a text of their own (stage 104). The text is kept only in this page's memory:
 * never in storage, a link, a synced save or a problem report.
 */
export function OwnTextForm({ initial, onStart, onStop }: { initial: string; onStart: (own: OwnText, raw: string) => void; onStop: (() => void) | undefined }) {
  const [raw, setRaw] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const start = () => {
    const r = prepareOwnText(raw);
    if ('problem' in r) {
      setProblem(t.ownProblem[r.problem]);
      area.current?.focus();
      return;
    }
    onStart(r, raw);
  };
  return (
    <section className="panel own-text" data-testid="endless-own-form">
      <h2 className="block-title">{t.ownTitle}</h2>
      <p>{t.ownHelp}</p>
      <p className="dim small" data-testid="endless-own-private">
        {t.ownPrivate}
      </p>
      <label htmlFor="own-text-input">{t.ownLabel}</label>
      <textarea
        ref={area}
        id="own-text-input"
        className="own-text-input"
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          setProblem(null);
        }}
        placeholder={t.ownPlaceholder}
        aria-describedby={problem ? 'own-text-problem' : undefined}
        aria-invalid={problem ? true : undefined}
        spellCheck={false}
        // Some browsers keep what was typed for the next visit.
        autoComplete="off"
        autoFocus
        rows={12}
        data-testid="endless-own-input"
        // A password manager or writing helper has no business in it.
        data-gramm="false"
        data-gramm_editor="false"
        data-enable-grammarly="false"
      />
      {problem && (
        <p className="notice" role="alert" id="own-text-problem" data-testid="endless-own-problem">
          {problem}
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={start} data-testid="endless-own-start">
          {t.ownStart}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onStop} data-testid="endless-own-stop">
          {t.ownStop}
        </button>
      </div>
    </section>
  );
}
