import type { SaveData, Quest } from '../core/storage';
import type { PlayMode } from '../core/types';
import { questDone, questParts, questProgress } from '../core/quests';
import { practiceLevels } from '../core/review';
import { levelById } from '../levels/outline';
import { strings } from '../i18n';
import { CodeText } from './CodeText';
import { openLevels } from './Home';

const t = strings.quests;

/** A quest as one sentence. */
export function questText(q: Quest): string {
  const [kind, arg] = questParts(q.id);
  if (kind === 'skill' && arg) return t.skill(arg, q.target);
  const f = (t.kinds as Record<string, ((n: number) => string) | undefined>)[kind ?? ''];
  return f ? f(q.target) : q.id;
}

/** This week's three quests, on the home screen. */
export function WeekQuests({ save, onPlay }: { save: SaveData; onPlay: (id: string, mode?: PlayMode) => void }) {
  const week = save.growth.week;
  if (!week) return null;
  const finished = week.quests.filter((q) => questDone(save, week.id, q)).length;
  return (
    <details className="side-part side-fold" data-testid="quests">
      <summary className="side-sub" title={t.help} data-testid="quests-summary">
        {t.heading}
        <span className="side-note">{t.summary(finished, week.quests.length)}</span>
      </summary>
      <ul className="quest-list">
        {week.quests.map((q) => {
          const n = questProgress(save, week.id, q, levelById);
          const done = questDone(save, week.id, q);
          const [kind, arg] = questParts(q.id);
          // For a skill quest, the shortest open level that needs the command.
          const practice = kind === 'skill' && arg && !done ? practiceLevels(openLevels(save), arg)[0] : undefined;
          return (
            <li key={q.id} className={done ? 'quest done' : 'quest'} data-testid={`quest-${kind}`} data-done={done}>
              <span className="quest-mark" aria-hidden="true">
                {done ? '✓' : '○'}
              </span>
              <span className="quest-text">
                <CodeText text={questText(q)} />
                <span className="quest-count">{done ? t.done : t.progress(n, q.target)}</span>
              </span>
              {practice && (
                <button type="button" className="btn btn-quiet small" onClick={() => onPlay(practice.id)} data-testid="quest-practice">
                  {t.practice}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
