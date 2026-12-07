import type { CheatEntry } from '../core/progress';
import { loc, strings } from '../i18n';

export function CheatSheet({ entries, open }: { entries: readonly CheatEntry[]; open?: boolean }) {
  const chapters = [...new Set(entries.map((e) => e.chapter))];
  return (
    <details className="panel cheat" open={open} data-testid="cheat-sheet">
      <summary className="panel-title">{strings.cheat.heading}</summary>
      {entries.length === 0 ? (
        <p className="dim">{strings.cheat.empty}</p>
      ) : (
        chapters.map((ch) => (
          <div key={ch} className="cheat-chapter">
            <h3 className="dim small">{strings.chapters[ch] ?? `Chapter ${ch}`}</h3>
            <dl className="cheat-list">
              {entries
                .filter((e) => e.chapter === ch)
                .map((e) => (
                  <div key={e.levelId + e.keys}>
                    <dt>
                      <kbd>{e.keys}</kbd>
                    </dt>
                    <dd>{loc(e.description)}</dd>
                  </div>
                ))}
            </dl>
          </div>
        ))
      )}
    </details>
  );
}
