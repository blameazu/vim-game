import type { Key, Level } from '../../core/types';
import { strings } from '../../i18n';
import { pageStrings } from '../../i18n/pages';
import { KeyChips } from '../KeyChips';
import { commandText } from '../commandText';

const t = pageStrings.game;

/** The keys of this try, and the commands the level allows. */
export function KeyLog({ level, keys }: { level: Level; keys: Key[] }) {
  const newKeys = new Set(level.newCommands.flatMap((c) => c.keys.split(' ')));
  return (
    <section className="panel" aria-labelledby="log-h">
      <h2 id="log-h" className="panel-title">
        {t.keyLog}
      </h2>
      {keys.length === 0 ? (
        <p className="dim">{t.keyLogEmpty}</p>
      ) : (
        <KeyChips keys={keys} testId="key-log" live />
      )}
      <p className="allowed">
        <span className="dim">{t.allowed}{strings.colon.trim()}</span>{' '}
        {level.allowed.map((a) => (
          <kbd key={a} className={newKeys.has(a) ? 'kbd-new' : undefined} title={commandText(a) || undefined}>
            {a === 'count' ? '1-9' : a}
            {newKeys.has(a) && <span className="visually-hidden"> ({t.newLabel})</span>}
          </kbd>
        ))}
      </p>
    </section>
  );
}
