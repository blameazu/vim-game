import { useMemo, useRef, useState } from 'react';
import type { Key, Level } from '../core/types';
import { browserName, buildReport, MAX_REPORT_MESSAGE, reportUrl } from '../core/report';
import { loc, locale } from '../i18n';
import { pageStrings } from '../i18n/pages';
import '../styles/09-report.css';

const t = pageStrings.report;

/**
 * "Report a problem", folded at the end of a level. It shows the exact text, then opens GitHub with
 * it filled in. Works without the game's server and without a game account.
 */
export function ReportProblem({ level, keys, shown = null }: { level: Level; keys: readonly Key[]; shown?: string | null }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [withKeys, setWithKeys] = useState(true);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const preview = useRef<HTMLPreElement>(null);

  const report = useMemo(
    () =>
      open
        ? buildReport(
            {
              message,
              level: { id: level.id, version: level.version, title: loc(level.title) },
              keys: withKeys ? keys : null,
              shown,
              browser: browserName(navigator.userAgent),
              lang: locale,
            },
            t.issue,
          )
        : null,
    [open, message, level, keys, withKeys, shown],
  );

  const copy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(`${report.title}\n\n${report.body}`);
      setCopied('yes');
    } catch {
      // No clipboard permission: select the text, so Ctrl-C copies it.
      if (preview.current) window.getSelection()?.selectAllChildren(preview.current);
      setCopied('no');
    }
  };

  return (
    <details
      className="report"
      data-testid="report"
      onToggle={(e) => setOpen(e.currentTarget.open)}
      // The game's own keys (F2 restarts, F4 hints) must not act on someone who is writing here.
      onKeyDown={(e) => e.stopPropagation()}
    >
      <summary>{t.open}</summary>
      {report && (
        <div className="report-form">
          <p className="dim small">{t.intro}</p>
          <label>
            {t.message}
            <textarea
              rows={3}
              maxLength={MAX_REPORT_MESSAGE}
              placeholder={t.placeholder}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setCopied(null);
              }}
              data-testid="report-message"
            />
          </label>
          {keys.length > 0 && (
            <label className="report-check">
              <input type="checkbox" checked={withKeys} onChange={(e) => setWithKeys(e.target.checked)} data-testid="report-keys" /> {t.includeKeys}
            </label>
          )}
          <h3 id="report-preview-h" className="panel-title">{t.preview}</h3>
          <pre ref={preview} className="share-text report-preview" tabIndex={0} role="region" aria-labelledby="report-preview-h" data-testid="report-preview">
            {`${report.title}\n\n${report.body}`}
          </pre>
          <p className="dim small">{t.privacy}</p>
          <div className="actions">
            {message.trim() ? (
              <a className="btn btn-primary" href={reportUrl(report)} target="_blank" rel="noopener noreferrer" data-testid="report-github">
                {t.github}
              </a>
            ) : (
              <button type="button" className="btn btn-primary" disabled data-testid="report-github">
                {t.github}
              </button>
            )}
            <button type="button" className="btn" onClick={() => void copy()} data-testid="report-copy">
              {t.copy}
            </button>
          </div>
          <p className="dim small" role="status" data-testid="report-status">
            {copied === 'yes' ? t.copied : copied === 'no' ? t.copyFailed : message.trim() ? t.next : t.writeFirst}
          </p>
        </div>
      )}
    </details>
  );
}
