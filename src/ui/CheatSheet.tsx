import { useEffect, useState } from 'react';
import type { CheatEntry } from '../core/progress';
import { loc, strings } from '../i18n';
import { CodeText } from './CodeText';

export function CheatSheet({ entries, open }: { entries: readonly CheatEntry[]; open?: boolean }) {
  const chapters = [...new Set(entries.map((e) => e.chapter))];
  const [shown, setShown] = useState(!!open);
  // Home shows this list too, and does not load these texts before someone opens it.
  const [when, setWhen] = useState<(keys: string) => string>(() => () => '');
  useEffect(() => {
    let here = true;
    if (shown) import('./whenToUse').then((m) => here && setWhen(() => m.whenToUse), () => undefined);
    return () => {
      here = false;
    };
  }, [shown]);
  return (
    <details className="panel cheat" open={open} onToggle={(e) => e.currentTarget.open && setShown(true)} data-testid="cheat-sheet">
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
                    <dd>
                      {loc(e.description)}
                      {when(e.keys) && (
                        <span className="dim">
                          {' · '}
                          <CodeText text={when(e.keys)} />
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
            </dl>
          </div>
        ))
      )}
    </details>
  );
}
