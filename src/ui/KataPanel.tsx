import type { SaveData } from '../core/storage';
import type { PlayMode } from '../core/types';
import { XP } from '../core/growth';
import { isPast } from '../core/progress';
import { DAILY_SET_AFTER, ENDLESS_READY, WINDOWS_AFTER, isNewcomer } from '../core/newcomer';
import { LEVELS } from '../levels/outline';
import { KATA_SETS, newKataSeed } from '../levels/kata';
import { strings } from '../i18n';
import { NextUnlock } from './Home';

const t = strings.kata;

/** Practice beside the path: the three kata sets and free practice. */
export function PracticePanel({ save, today, onPlay, onSandbox, onEndless, onDusk, onWindows, endless }: { save: SaveData; today: string; onPlay: (id: string, mode?: PlayMode) => void; onSandbox: () => void; onEndless: () => void; onDusk: () => void; onWindows: () => void; endless?: { today: number; goal: number; days: number; played?: boolean; farthest?: number } }) {
  const todayRounds = Math.min(XP.kataPerDay, save.growth.kata[today] ?? 0);
  const sandboxOpen = !isNewcomer(save);
  // Nothing to practice before the first level: the panel waits.
  if (!sandboxOpen) return null;
  const openSets = KATA_SETS.filter((set) => isPast(LEVELS, set.after, save));
  const locked = KATA_SETS.filter((set) => !isPast(LEVELS, set.after, save)).map((set) => ({ after: set.after, name: `${t.heading}: ${t.sets[set.id]}` }));
  return (
    <section className="side-panel practice" aria-labelledby="practice-h">
      <h2 id="practice-h" className="side-title">
        {strings.home.practiceHeading}
      </h2>
      <div className="practice-list">
      <div className="side-part" data-testid="endless-entry">
        <button type="button" className="row-btn row-btn-lead" onClick={onEndless} data-testid="endless-open">
          <span>∞ {strings.endless.entry}</span>
          <span className="row-sub" data-testid="endless-entry-sub">
            {endless && (endless.today > 0 || endless.days > 0) ? strings.endless.entryToday(endless.today, endless.goal, endless.days) : endless?.played || isPast(LEVELS, ENDLESS_READY, save) ? strings.endless.entryHelp : strings.endless.entryEarly(LEVELS.findIndex((l) => l.id === ENDLESS_READY) + 1)}
          </span>
        </button>
      </div>
      {/* Once the first moves are known: with only steps there is one road and nothing to choose. */}
      {isPast(LEVELS, DAILY_SET_AFTER, save) && (
        <div className="side-part">
          <button type="button" className="row-btn row-btn-lead" onClick={onDusk} data-testid="dusk-open">
            <span>{strings.dusk.title}</span>
            <span className="row-sub">{endless?.farthest ? strings.dusk.entryBest(endless.farthest) : strings.dusk.entry}</span>
          </button>
        </div>
      )}
      {/* Folded: endless practice trains the same moves, so the three sets do not need three rows. */}
      {openSets.length > 0 && (
        <div className="side-part" data-testid="kata">
          <details className="side-fold" open={todayRounds > 0} data-testid="kata-fold">
            <summary className="side-sub" title={t.help}>
              {t.heading}
              <span className="side-note" data-testid="kata-today">
                {t.today(todayRounds, XP.kataPerDay)}
              </span>
            </summary>
            <ul className="rows">
              {openSets.map((set) => {
                return (
                  <li key={set.id}>
                    <button
                      type="button"
                      className="row-btn"
                      onClick={() => onPlay(`kata-${set.id}-${newKataSeed(set.id)}`, { kind: 'kata', set: set.id })}
                      data-testid={`kata-${set.id}`}
                    >
                      <span>{t.sets[set.id]}</span>
                      <span className="row-sub">{set.allowed.filter((c) => c !== 'count').join(' ') + (set.allowed.includes('count') ? ' 3w' : '')}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </details>
          <NextUnlock locked={locked} testid="kata-next" />
        </div>
      )}
      <div className="side-part" data-testid="sandbox">
        <button type="button" className="row-btn" onClick={onSandbox} data-testid="sandbox-open">
          <span>{strings.sandbox.heading}</span>
          <span className="row-sub">{strings.sandbox.help}</span>
        </button>
      </div>
      {isPast(LEVELS, WINDOWS_AFTER, save) && (
        <div className="side-part">
          <button type="button" className="row-btn" onClick={onWindows} data-testid="windows-open">
            <span>{strings.windows.title}</span>
            <span className="row-sub">{strings.windows.entry}</span>
          </button>
        </div>
      )}
      </div>
    </section>
  );
}
