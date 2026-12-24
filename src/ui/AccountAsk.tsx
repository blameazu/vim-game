import { useState } from 'react';
import { strings } from '../i18n';
import { forgetsAfterAWeek } from './install';
import { ACCOUNT_SCREEN, PageLink, type Go } from './NavBar';

const t = strings.account.ask;
const KEY = 'vim-path-coach/account-ask';

/** True once the player said no. */
export function accountAskOff(): boolean {
  try {
    return localStorage.getItem(KEY) === 'no';
  } catch {
    return false;
  }
}

/** After a chapter, for a player without an account: what they have is only in this browser. */
export function AccountAsk({ done, go }: { done: number; go: Go }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <section className="panel account-ask" aria-labelledby="account-ask-h" data-testid="account-ask">
      <h2 id="account-ask-h" className="panel-title">
        {t.title}
      </h2>
      <p className="small">
        {t.why(done)}
        {forgetsAfterAWeek() && ` ${t.safari}`}
      </p>
      <div className="actions">
        <PageLink to={ACCOUNT_SCREEN} go={go} current={false} testId="account-ask-yes" className="btn">
          {t.yes}
        </PageLink>
        <button
          type="button"
          className="btn"
          onClick={() => {
            try {
              localStorage.setItem(KEY, 'no');
            } catch {
              // Asked again at the next chapter.
            }
            setGone(true);
          }}
          data-testid="account-ask-no"
        >
          {t.no}
        </button>
      </div>
    </section>
  );
}
