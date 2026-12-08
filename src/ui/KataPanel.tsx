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
    <section className="panel" aria-labelledby="kata-h" data-testid="kata">
      <h2 id="kata-h" className="panel-title">
        {t.heading}
      </h2>
      <p className="dim small">{t.help}</p>
      <div className="extra-grid">
        {KATA_SETS.map((set) => {
          const open = !!save.best[set.after];
          const chapter = strings.chapters[levelById(set.after)?.chapter ?? 0] ?? '';
          return (
            <button
              key={set.id}
              type="button"
              className="level-card extra-card"
              disabled={!open}
              onClick={() => onPlay(`kata-${set.id}-${newKataSeed(set.id)}`, { kind: 'kata', set: set.id })}
              data-testid={`kata-${set.id}`}
            >
              <span className="level-name">
                {t.sets[set.id]}
                <span className="level-keys">{open ? t.commands(set.allowed.filter((c) => c !== 'count').join(' ') + (set.allowed.includes('count') ? ' 3w' : '')) : `🔒 ${t.locked(chapter)}`}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="dim small" data-testid="kata-today">
        {t.today(todayRounds, XP.kataPerDay)} · {t.rounds(rounds)}
      </p>
    </section>
  );
}
