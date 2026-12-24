import { pageStrings } from '../i18n/pages';

const t = pageStrings.anonStats;

/** Asked once, on a result screen: may the game send anonymous level stats? */
export function StatsAsk({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  return (
    <section className="panel stats-ask" aria-labelledby="stats-ask-h" data-testid="stats-ask">
      <h2 id="stats-ask-h" className="panel-title">
        {t.ask}
      </h2>
      <p className="small">{t.what}</p>
      <p className="small dim">{t.change}</p>
      <div className="actions">
        <button type="button" className="btn" onClick={() => onAnswer(true)} data-testid="stats-yes">
          {t.yes}
        </button>
        <button type="button" className="btn" onClick={() => onAnswer(false)} data-testid="stats-no">
          {t.no}
        </button>
      </div>
    </section>
  );
}
