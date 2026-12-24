import { loc, say, strings } from '../i18n';
import { LEVELS } from '../levels/outline';

/** In place of a page of zeros: what fills it, and the way there. */
export function FirstStep({ what, onPlay, canSignIn }: { what: string; onPlay: (id: string) => void; canSignIn: boolean }) {
  const first = LEVELS[0]!;
  return (
    <div className="first-step" data-testid="first-step">
      <p>{what}</p>
      <button type="button" className="btn btn-primary" onClick={() => onPlay(first.id)} data-testid="first-step-play" data-enter>
        {strings.home.start} <span className="dim">1.</span> {loc(first.title)}
      </button>
      {canSignIn && <p className="dim small">{say('Played on another device? Sign in under Settings and your progress comes along.', '在別的裝置玩過？到「設定」登入，進度就會過來。')}</p>}
    </div>
  );
}
