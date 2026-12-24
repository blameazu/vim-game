import { SET_ROUNDS, kpmOf, type SessionStats } from '../../core/endless';
import { DAILY_ROUNDS } from '../../core/endlessDaily';
import { t } from './shared';

/** Where the set is, and how its pace compares with the best set (ahead or behind, in words and a sign). */
export function SetRace({ set, best }: { set: SessionStats; best: number }) {
  const kpm = kpmOf(set);
  return (
    <span className="dim" data-testid="endless-set">
      {t.setProgress(set.rounds, SET_ROUNDS)}
      {best > 0 && set.rounds >= 3 && <span data-testid="endless-race"> · {kpm >= best ? t.raceAhead(kpm - best) : t.raceBehind(best - kpm)}</span>}
    </span>
  );
}

/** Where the daily set is, and its pace against a friend's speed (from their link) or the player's best on it. */
export function DailyRace({ done, set, vs, own }: { done: number; set: SessionStats; vs: number; own: number }) {
  const kpm = kpmOf(set);
  const race = done < 3 ? null : vs > 0 ? (kpm >= vs ? t.vsAhead(kpm - vs) : t.vsBehind(vs - kpm)) : own > 0 ? (kpm >= own ? t.ownAhead(kpm - own) : t.ownBehind(own - kpm)) : null;
  return (
    <span className="dim" data-testid="endless-daily">
      {t.dailyProgress(done, DAILY_ROUNDS)}
      {race && <span data-testid="endless-race"> · {race}</span>}
    </span>
  );
}
