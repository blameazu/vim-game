import { useMemo, useState } from 'react';
import { allPlayed, OPTIONAL_CHAPTERS, pathDone } from '../core/optional';
import type { SaveData } from '../core/storage';
import { findCommand } from '../core/findCommand';
import { firstUnfinished, isUnlocked, startIndex } from '../core/progress';
import { PART_STARTS, partProgress } from '../core/way';
import { loc, say, strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { LEVELS } from '../levels/outline';
import { drillOf } from '../core/endlessData';
import { CodeText } from './CodeText';
import { Emblem } from './Emblem';
import type { Go } from './NavBar';
import { GuidesLink, RealVimLink } from './PageRows';
import { whenToUse } from './whenToUse';
import '../styles/09-chapters.css';

const end = pageStrings.chapterEnd;
const CHAPTERS = [...new Set(LEVELS.map((l) => l.chapter))];

export interface ChaptersPageProps {
  save: SaveData;
  onPlay: (levelId: string) => void;
  /** Start from this chapter: everything before it opens too. */
  onStart: (chapter: number) => void;
  go: Go;
  onBack: () => void;
}

/** The whole way on one page: every chapter with its commands, a search, and a start further on for those who know some Vim. */
export function ChaptersPage({ save, onPlay, onStart, go, onBack }: ChaptersPageProps) {
  const [query, setQuery] = useState('');
  const found = useMemo(() => findCommand(LEVELS, query, (l, c) => `${loc(c.description)} ${c.description.en} ${loc(l.title)}`, (c) => whenToUse(c.keys)), [query]);
  const parts = partProgress(LEVELS, save);
  // With the whole path done this page is for picking a chapter to drill: nothing is folded then.
  const allDone = parts.every((p) => p.done === p.total);
  const next = pathDone(LEVELS, save) ? undefined : LEVELS[firstUnfinished(LEVELS, save)]!;
  /** Where the normal order would go on. */
  const inOrder = LEVELS[firstUnfinished(LEVELS, { ...save, start: undefined })]!;
  const open = (id: string) => isUnlocked(LEVELS, LEVELS.findIndex((l) => l.id === id), save);
  const startHere = (chapter: number) => {
    onStart(chapter);
    onPlay(LEVELS.find((l) => l.chapter === chapter)!.id);
  };
  // A finished chapter with commands endless practice has rounds for can be drilled there (stage 65).
  const drillable = (levels: typeof LEVELS) => {
    const d = drillOf(levels.flatMap((l) => l.newCommands.map((c) => c.keys)));
    return d.moves.length + d.edits.length > 0;
  };
  const chapterName = (ch: number) => `${ch}. ${strings.chapters[ch] ?? ''}`;

  const renderChapter = (ch: number) => {
    const levels = LEVELS.filter((l) => l.chapter === ch);
    const done = levels.filter((l) => save.best[l.id]).length;
    const here = next?.chapter === ch && done < levels.length;
    const goOn = levels.find((l) => !save.best[l.id]) ?? levels[0]!;
    return (
      <li key={ch} className={here ? 'route-row here' : 'route-row'} data-testid={`route-${ch}`} aria-current={here ? 'step' : undefined}>
        <span className="route-chapter">
          <Emblem chapter={ch} /> {chapterName(ch)}
          <span className="dim small route-count">
            {' '}
            {done === levels.length ? say('done', '已完成') : `${done}/${levels.length}`}
            {OPTIONAL_CHAPTERS.has(ch) && ` · ${strings.select.optional}`}
            {here && ` · ${say('you are here', '你在這裡')}`}
          </span>
          <span className="small route-can">{end.canDo[ch]}</span>
        </span>
        <span className="route-keys">
          {levels.flatMap((l) => l.newCommands).map((c) => (
            <kbd key={c.keys} title={loc(c.description)}>
              {c.keys}
            </kbd>
          ))}
        </span>
        <span className="route-actions">
          {done === levels.length && drillable(levels) && (
            <button type="button" className="btn btn-quiet small" onClick={() => go({ name: 'endless', chapter: ch })} data-testid={`route-drill-${ch}`} aria-label={`${say('Drill', '專練')}: ${chapterName(ch)}`}>
              ∞ {say('Drill', '專練')}
            </button>
          )}
          {open(goOn.id) ? (
            <button type="button" className={here ? 'btn btn-primary small' : 'btn btn-quiet small'} onClick={() => onPlay(goOn.id)} data-testid={`route-play-${ch}`} data-enter={here || undefined} aria-label={`${say('Play', '去玩')} ${chapterName(ch)}`}>
              {say('Play', '去玩')}
            </button>
          ) : (
            <button type="button" className="btn btn-quiet small" onClick={() => startHere(ch)} data-testid={`route-start-${ch}`} aria-label={`${say('Start here', '從這裡開始')}: ${chapterName(ch)}`}>
              {say('Start here', '從這裡開始')}
            </button>
          )}
        </span>
      </li>
    );
  };

  return (
    <main className="chapters-page" data-testid="chapters-page">
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onBack} data-testid="back">
          ← {strings.nav.levels}
        </button>
        <h1 className="game-title">{strings.chaptersPage.link}</h1>
      </header>
      <section className="panel">
      <p>
        {say(
          'New to Vim? Go from top to bottom. Know some already? Find the first chapter with a command you are not sure about, and start there. The chapters before it stay open.',
          '沒用過 Vim，就從上往下玩。已經會一些的話，找第一個有你沒把握的指令的章節，從那裡開始。前面的章節一樣可以玩。',
        )}
      </p>
      {startIndex(LEVELS, save) > 0 && !allPlayed(LEVELS, save) && (
        <p className="small" data-testid="route-started">
          <span className="dim">{say(`You chose to start at chapter ${save.start!.chapter}.`, `你選擇從第 ${save.start!.chapter} 章開始。`)}</span>{' '}
          <button type="button" className="btn btn-quiet small" onClick={() => onStart(0)} data-testid="route-from-top">
            {say('Go in order instead, from', '改回照順序玩，從')} {LEVELS.indexOf(inOrder) + 1}. {loc(inOrder.title)}
          </button>
        </p>
      )}
      <label className="route-search">
        <span>{say('Find a command', '找指令')}</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={say('ciw, Ctrl-r, paste…', 'ciw、Ctrl-r、貼上…')} autoCapitalize="off" autoComplete="off" spellCheck={false} data-testid="route-search" />
      </label>
      </section>
      <p className="visually-hidden" role="status">
        {query.trim() && say(`${found.length} found`, `找到 ${found.length} 個`)}
      </p>
      {query.trim() ? (
        found.length === 0 ? (
          <p className="panel dim" data-testid="route-none">
            {say('The game does not teach this one. Try another word.', '遊戲沒有教這個。換個字試試。')}
          </p>
        ) : (
          <ul className="panel route-list" data-testid="route-found">
            {found.map(({ command, level }) => (
              <li key={level.id + command.keys} className="route-row">
                <span className="route-chapter">
                  <kbd>{command.keys}</kbd> <CodeText text={loc(command.description)} />
                </span>
                <span className="dim small route-where">
                  {whenToUse(command.keys) && (
                    <>
                      <CodeText text={whenToUse(command.keys)} />
                      {' · '}
                    </>
                  )}
                  {chapterName(level.chapter)} · {LEVELS.indexOf(level) + 1}. {loc(level.title)}
                </span>
                {open(level.id) ? (
                  <button type="button" className="btn small" onClick={() => onPlay(level.id)} data-testid={`found-${level.id}`}>
                    {say('Play', '去玩')}
                  </button>
                ) : (
                  <button type="button" className="btn small" onClick={() => startHere(level.chapter)} data-testid={`found-start-${level.chapter}`}>
                    {say(`Start at chapter ${level.chapter}`, `從第 ${level.chapter} 章開始`)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )
      ) : (
        PART_STARTS.map((from, i) => {
          const inPart = CHAPTERS.filter((ch) => ch >= from && ch < (PART_STARTS[i + 1] ?? Infinity));
          return (
            <section key={from} className="panel route-window" aria-labelledby={`part-${i}`}>
              <h2 id={`part-${i}`} className="block-title route-part">
                {strings.parts[i]} <span className="dim small">{say('Chapters', '第')} {inPart[0]}–{inPart.at(-1)}{say('', ' 章')} · {end.partCount(parts[i]!.done, parts[i]!.total)}</span>
              </h2>
              {!allDone && parts[i]!.done === parts[i]!.total ? (
                // Behind the player: one line to open, not a screen to scroll past.
                <details data-testid={`part-done-${i}`}>
                  <summary className="dim small">{end.parts[i]}</summary>
                  <ol className="route-list">{inPart.map(renderChapter)}</ol>
                </details>
              ) : (
                <>
                  <p className="dim small">{end.parts[i]}</p>
                  <ol className="route-list">{inPart.map(renderChapter)}</ol>
                </>
              )}
            </section>
          );
        })
      )}
      <div className="panel">
        <RealVimLink go={go} />
        <GuidesLink />
      </div>
    </main>
  );
}
