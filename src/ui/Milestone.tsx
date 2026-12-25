import type { ChapterDone } from '../core/newcomer';
import { drillOf } from '../core/endlessData';
import { partOf } from '../core/way';
import { loc, strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { Emblem } from './Emblem';

const t = pageStrings.chapterEnd;

/** After this part ("Change text") a player can add, delete, change, copy and undo: enough for a file of their own. */
const EVERYDAY_PART = 1;

const Keys = ({ list }: { list: readonly string[] }) => (
  <>
    {list.map((c) => (
      <span key={c}>
        <kbd>{c}</kbd>{' '}
      </span>
    ))}
  </>
);

const SHOWN_TASKS = 3;

/** The keys a chapter's levels take without its commands, and the player's best for the same levels. */
export interface KeysSaved {
  levels: number;
  naive: number;
  you: number;
}

/** On the result screen, the first time a chapter is finished: what the player can do now, and what is next. */
export function ChapterCard({ done, saved, learned, onTask, onDrill, onRealVim }: { done: ChapterDone; saved?: KeysSaved | null; learned: number; onTask: (id: string) => void; onDrill?: (chapter: number) => void; onRealVim: () => void }) {
  const name = (ch: number) => strings.chapters[ch] ?? '';
  const drill = drillOf(done.commands);
  const part = partOf(done.chapter);
  const partName = strings.parts[part]!;
  const endsPart = !!done.next && done.partLeft === 0;
  return (
    <section className="panel milestone" aria-labelledby="milestone-h" data-testid="chapter-done">
      <h2 id="milestone-h" className="milestone-title">
        <Emblem chapter={done.chapter} /> {t.title(done.chapter, name(done.chapter))}
      </h2>
      {t.canDo[done.chapter] && (
        <p className="milestone-now" data-testid="can-do">
          {t.now} <strong>{t.canDo[done.chapter]}</strong> <Keys list={done.commands} />
        </p>
      )}
      {saved && <p data-testid="chapter-saved">{t.saved(saved.levels, saved.naive, saved.you)}</p>}
      {/* A few are enough to choose from; home lists them all. After the last chapter the big button leads to them. */}
      {done.tasks.length > 0 && !done.pathDone && (
        <p data-testid="new-tasks">
          <span className="dim">{t.newTasks}</span>{' '}
          {done.tasks.slice(0, SHOWN_TASKS).map((l) => (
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
      {(endsPart || done.pathDone || done.levels.half) && (
        <p className="dim" data-testid="way-done">
          {endsPart && <><strong>{t.partDone(part + 1, partName)}</strong> </>}
          {done.pathDone ? <strong>{done.startedAt ? t.startDone(done.startedAt) : t.pathDone(done.levels.done, learned)}</strong> : done.levels.half && t.way(done.levels.done, done.levels.total)}
        </p>
      )}
      {(done.pathDone || (endsPart && part === EVERYDAY_PART)) && (
        <p data-testid="path-end">
          {done.pathDone ? t.pathEnd : t.ownFile}{' '}
          <button type="button" className="btn" onClick={onRealVim} data-testid="end-real-vim">
            {strings.realVim.link}
          </button>
        </p>
      )}
      {done.next && (
        <p>
          <span className="dim">{t.next}</span> {name(done.next.chapter)} <Keys list={done.next.commands} />
        </p>
      )}
      {done.optional.length > 0 && (
        <p className="dim" data-testid="optional-chapters">
          {t.optional(done.optional.map((ch) => `${ch}. ${name(ch)}`))}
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
