import { useState, type ReactNode } from 'react';
import type { Level } from '../core/types';
import type { SaveData } from '../core/storage';
import { bestStars, firstUnfinished, isUnlocked, startIndex } from '../core/progress';
import { loc, strings } from '../i18n';
import { Stars } from './Stars';
import { Emblem } from './Emblem';

const t = strings.select;

export interface LevelSelectProps {
  levels: readonly Level[];
  save: SaveData;
  onPlay: (id: string) => void;
  /** Across the top: the Continue button and overall progress. */
  lead?: ReactNode;
  /** The side column: today (daily puzzles, review, quests) and practice. */
  side?: ReactNode;
  sideLabel?: string;
  /** After the chapters: real tasks. */
  bottom?: ReactNode;
}

export function LevelSelect({ levels, save, onPlay, lead, side, sideLabel, bottom }: LevelSelectProps) {
  const chapters = [...new Set(levels.map((l) => l.chapter))];
  const allDone = levels.every((l) => save.best[l.id]);
  const nextIndex = allDone ? -1 : firstUnfinished(levels, save);
  // Only the chapter with the next level starts open.
  const [openChapters, setOpenChapters] = useState<ReadonlySet<number>>(
    () => new Set(chapters.filter((ch) => levels[nextIndex]?.chapter === ch)),
  );
  const toggleChapter = (ch: number, open: boolean) =>
    setOpenChapters((s) => {
      if (s.has(ch) === open) return s;
      const next = new Set(s);
      if (open) next.add(ch);
      else next.delete(ch);
      return next;
    });

  const renderChapter = (ch: number) => {
        const inChapter = levels.filter((l) => l.chapter === ch);
        const done = inChapter.filter((l) => save.best[l.id]).length;
        const stars = inChapter.reduce((n, l) => n + bestStars(l, save), 0);
        return (
        <details
          key={ch}
          className="chapter"
          open={openChapters.has(ch)}
          onToggle={(e) => toggleChapter(ch, e.currentTarget.open)}
          data-testid={`chapter-${ch}`}
        >
          <summary className="chapter-head">
            <h2 id={`ch-${ch}`} className="chapter-title">
              <Emblem chapter={ch} /> {ch}. {strings.chapters[ch] ?? ''}
            </h2>
            <span className="chapter-meta" data-testid={`chapter-meta-${ch}`}>
              {t.chapterMeta(done, inChapter.length, stars, inChapter.length * 3)}
            </span>
          </summary>
          <ol className="rows level-list">
            {levels.map((level, i) => {
              if (level.chapter !== ch) return null;
              const open = isUnlocked(levels, i, save);
              const stars = bestStars(level, save);
              const best = save.best[level.id];
              return (
                <li key={level.id}>
                  <button
                    type="button"
                    className="row-btn level-row"
                    disabled={!open}
                    onClick={() => onPlay(level.id)}
                    data-testid={`level-${level.id}`}
                    title={open ? undefined : t.lockedHint}
                    aria-current={i === nextIndex ? 'step' : undefined}
                  >
                    <span className="level-num">{i + 1}</span>
                    <span className="level-title">
                      {loc(level.title)}
                      <span className="level-keys">
                        {level.newCommands.map((c) => c.keys).join(' ') ||
                          (levels[i + 1]?.chapter !== ch ? t.challenge : t.practice)}
                      </span>
                    </span>
                    {open ? (
                      <>
                        <Stars count={stars} label={t.starsLabel(stars)} />
                        <span className="level-best">{best ? t.best(best.keys) : ''}</span>
                      </>
                    ) : (
                      <span className="visually-hidden">{t.locked}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </details>
        );
  };
  // Finished (or skipped) chapters at the start fold into one row, so the current chapter is near the top.
  const start = startIndex(levels, save);
  const doneLead: number[] = [];
  for (const ch of chapters) {
    if (levels.every((l, i) => l.chapter !== ch || i < start || save.best[l.id])) doneLead.push(ch);
    else break;
  }
  const grouped = doneLead.length >= 2 && doneLead.length < chapters.length ? doneLead : [];
  const groupLevels = levels.filter((l) => grouped.includes(l.chapter));
  const groupDone = groupLevels.filter((l) => save.best[l.id]).length;
  const groupStars = groupLevels.reduce((n, l) => n + bestStars(l, save), 0);

  // Chapters past the next one fold too, while nothing in them can be played.
  const later: number[] = [];
  for (const ch of [...chapters].reverse()) {
    if (levels.some((l, i) => l.chapter === ch && isUnlocked(levels, i, save))) break;
    later.unshift(ch);
  }
  later.shift();
  const folded = later.length >= 2 ? later : [];

  return (
    <main className="select home" data-testid="level-select">
      {lead}
      <div className="home-grid">
        <div className="home-path">
      {grouped.length > 0 && (
        <details className="done-group" data-testid="done-chapters">
          <summary className="chapter-head">
            <h2 className="chapter-title">{(groupDone === groupLevels.length ? t.doneChapters : t.earlierChapters)(grouped[0]!, grouped[grouped.length - 1]!)}</h2>
            <span className="chapter-meta">{t.chapterMeta(groupDone, groupLevels.length, groupStars, groupLevels.length * 3)}</span>
          </summary>
          {grouped.map(renderChapter)}
        </details>
      )}
      {chapters.filter((ch) => !grouped.includes(ch) && !folded.includes(ch)).map(renderChapter)}
      {folded.length > 0 && (
        <details className="done-group" data-testid="later-chapters">
          <summary className="chapter-head">
            <h2 className="chapter-title">{t.laterChapters(folded.length)}</h2>
            <span className="chapter-meta later-emblems" aria-hidden="true">
              {/* The first ones, on one line: a taste of what is ahead. */}
              {folded.slice(0, 12).map((ch) => (
                <Emblem key={ch} chapter={ch} />
              ))}
            </span>
          </summary>
          {folded.map(renderChapter)}
        </details>
      )}

      {bottom}

        </div>
        {side && (
          <aside className="home-side" aria-label={sideLabel ?? t.sideLabel}>
            {side}
          </aside>
        )}
      </div>
    </main>
  );
}
