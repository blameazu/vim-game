import type { SaveData } from '../core/storage';
import type { PlayMode } from '../core/types';
import { XP } from '../core/growth';
import { KATA_SETS, newKataSeed } from '../levels/kata';
import { levelById } from '../levels';
import { strings } from '../i18n';

const t = strings.kata;

/** Kata on the home screen: one button per command set. */
export function KataPanel({ save, today, onPlay }: { save: SaveData; today: string; onPlay: (id: string, mode?: PlayMode) => void }) {
  const rounds = save.records.filter((r) => r.completed && r.mode?.kind === 'kata').length;
  const todayRounds = Math.min(XP.kataPerDay, save.growth.kata[today] ?? 0);
  return (
    <section className="side-block" aria-labelledby="kata-h" data-testid="kata">
      <h2 id="kata-h" className="panel-title">
        {t.heading}
      </h2>
      <p className="dim small">{t.help}</p>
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
                <span className="row-sub">{open ? t.commands(set.allowed.filter((c) => c !== 'count').join(' ') + (set.allowed.includes('count') ? ' 3w' : '')) : t.locked(chapter)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="dim small" data-testid="kata-today">
        {t.today(todayRounds, XP.kataPerDay)} · {t.rounds(rounds)}
      </p>
    </section>
  );
}
