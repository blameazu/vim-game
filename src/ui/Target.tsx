import { Fragment, type ReactNode } from 'react';
import { lineChanges, pairLines } from '../core/diff';
import { pageStrings } from '../i18n/pages';

const t = pageStrings.game;

/** The text to make, line by line, with what the player's text still lacks marked (not only by color). */
export function Target({ target, lines, note, id }: { target: readonly string[]; lines: readonly string[]; note?: ReactNode; id: string }) {
  const pairs = pairLines(lines, target);
  return (
    <section className="panel target" aria-labelledby={`${id}-h`} data-testid={id}>
      <h2 id={`${id}-h`} className="panel-title">
        {t.target}
        {note}
        {/* In the title, not a line of its own: the editor below must not move when it goes. */}
        {lines.length > target.length && <span className="target-extra"> · ✗ {t.extraLines(lines.length - target.length)}</span>}
      </h2>
      <pre className="target-text">
        {target.map((line, i) => {
          const from = pairs[i];
          // A line that is not there at all is new from end to end.
          const changes = from == null ? [{ from: 0, to: line.length }] : lineChanges(lines[from]!, line).target;
          const wrong = changes.length > 0;
          return (
            <div key={i} className={wrong ? 'target-line target-line-diff' : 'target-line'}>
              <span className="target-mark" aria-label={wrong ? t.lineDiffers : t.lineMatches}>
                {wrong ? '✗' : '✓'}
              </span>
              {changes.map((c, n) => (
                <Fragment key={n}>
                  {line.slice(changes[n - 1]?.to ?? 0, c.from)}
                  {/* Nothing to add here, only to take out: a thin mark that moves no letter. */}
                  <mark className={c.to > c.from ? undefined : 'target-cut'}>{line.slice(c.from, c.to)}</mark>
                </Fragment>
              ))}
              {line.slice(changes.at(-1)?.to ?? 0) || (line === '' && ' ')}
            </div>
          );
        })}
      </pre>
    </section>
  );
}
