import type { ChapterDone } from '../core/newcomer';
import { drillOf } from '../core/endlessData';
import { loc, strings } from '../i18n';
import { Emblem } from './Emblem';

const t = strings.milestone;

const Keys = ({ list }: { list: readonly string[] }) => (
  <>
    {list.map((c) => (
      <span key={c}>
        <kbd>{c}</kbd>{' '}
      </span>
    ))}
  </>
);

/** On the result screen, the first time a chapter is finished: what the player can do now, and what is next. */
export function ChapterCard({ done, onTask, onDrill }: { done: ChapterDone; onTask: (id: string) => void; onDrill?: (chapter: number) => void }) {
  const name = (ch: number) => strings.chapters[ch] ?? '';
  const drill = drillOf(done.commands);
  return (
    <section className="panel milestone" aria-labelledby="milestone-h" data-testid="chapter-done">
      <h2 id="milestone-h" className="milestone-title">
        <Emblem chapter={done.chapter} /> {t.title(done.chapter, name(done.chapter))}
      </h2>
      {done.chapter === 0 && <p>{t.survived}</p>}
      {done.commands.length > 0 && (
        <p>
          <span className="dim">{t.learned}</span> <Keys list={done.commands} />
        </p>
      )}
      {done.tasks.length > 0 && (
        <p data-testid="new-tasks">
          <span className="dim">{t.newTasks}</span>{' '}
          {done.tasks.map((l) => (
            <button key={l.id} type="button" className="btn" onClick={() => onTask(l.id)} data-testid={`new-${l.id}`}>
              {loc(l.title)}
            </button>
          ))}
        </p>
      )}
      {/* Not after chapter 0: its rounds need moves that come in chapter 1 and 2. */}
      {onDrill && done.chapter > 0 && drill.moves.length + drill.edits.length > 0 && (
        <p>
          <button type="button" className="btn" onClick={() => onDrill(done.chapter)} data-testid="chapter-drill">
            ∞ {t.drill}
          </button>
        </p>
      )}
      <p className="dim" data-testid="way-done">
        {t.way(done.levels.done, done.levels.total, done.levels.half)}
      </p>
      {done.next && (
        <p>
          <span className="dim">{t.next}</span> {name(done.next.chapter)} <Keys list={done.next.commands} />
        </p>
      )}
    </section>
  );
}

/** Once the first moves of endless practice are learned: the way there. */
export function EndlessInvite({ onEndless }: { onEndless: () => void }) {
  return (
    <section className="panel endless-invite" aria-labelledby="invite-h" data-testid="endless-invite">
      <h2 id="invite-h" className="panel-title">
        ∞ {strings.endless.entry}
      </h2>
      <p>{t.invite}</p>
      <button type="button" className="btn" onClick={onEndless} data-testid="invite-go">
        {t.inviteGo}
      </button>
    </section>
  );
}
