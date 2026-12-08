import type { SaveData } from '../core/storage';
import type { PlayMode } from '../core/types';
import { XP } from '../core/growth';
import { KATA_SETS, newKataSeed } from '../levels/kata';
import { levelById } from '../levels';
import { strings } from '../i18n';

const t = strings.kata;

/** Practice beside the path: the three kata sets and free practice. */
export function PracticePanel({ save, today, onPlay, onSandbox }: { save: SaveData; today: string; onPlay: (id: string, mode?: PlayMode) => void; onSandbox: () => void }) {
  const todayRounds = Math.min(XP.kataPerDay, save.growth.kata[today] ?? 0);
  const sandboxOpen = Object.keys(save.best).length > 0;
  return (
    <section className="side-panel" aria-labelledby="practice-h">
      <h2 id="practice-h" className="side-title">
        {strings.home.practiceHeading}
      </h2>
      <div className="side-part" data-testid="kata">
        <h3 className="side-sub" title={t.help}>
          {t.heading}
          <span className="side-note" data-testid="kata-today">
            {t.today(todayRounds, XP.kataPerDay)}
          </span>
        </h3>
        <ul className="rows">
          {KATA_SETS.map((set) => {
            const open = !!save.best[set.after];
            const chapter = strings.chapters[levelById(set.after)?.chapter ?? 0] ?? '';
            return (
              <li key={set.id}>
                <button
                  type="button"
                  className="row-btn"
                  disabled={!open}
                  onClick={() => onPlay(`kata-${set.id}-${newKataSeed(set.id)}`, { kind: 'kata', set: set.id })}
                  data-testid={`kata-${set.id}`}
                >
                  <span>{t.sets[set.id]}</span>
                  <span className="row-sub">{open ? set.allowed.filter((c) => c !== 'count').join(' ') + (set.allowed.includes('count') ? ' 3w' : '') : t.locked(chapter)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="side-part" data-testid="sandbox">
        <button type="button" className="row-btn" disabled={!sandboxOpen} onClick={onSandbox} data-testid="sandbox-open">
          <span>{strings.sandbox.heading}</span>
          <span className="row-sub">{sandboxOpen ? strings.sandbox.help : strings.sandbox.locked}</span>
        </button>
      </div>
    </section>
  );
}
