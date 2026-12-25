import { useState, type ReactNode } from 'react';
import { OPTIONAL_CHAPTERS, pathDone } from '../core/optional';
import type { LevelInfo } from '../core/types';
import type { SaveData } from '../core/storage';
import { bestStars, firstUnfinished, isUnlocked, startIndex } from '../core/progress';
import { loc, strings } from '../i18n';
import { Stars } from './Stars';
import { Emblem } from './Emblem';
import { WayMap } from './WayMap';

const t = strings.select;

export interface LevelSelectProps {
  levels: readonly LevelInfo[];
  save: SaveData;
  onPlay: (id: string) => void;
  /** The player on the map, and what stands in its corner. */
  monk?: ReactNode;
  soFar?: ReactNode;
  /** Above the chapters: the Continue button. */
  lead?: ReactNode;
  /** Under the path on a wide screen, between today and the path on a narrow one: practice. */
  practice?: ReactNode;
  /** The side column: today (daily puzzles, review, quests). */
  side?: ReactNode;
  sideLabel?: string;
  /** Right after the chapters: the way to the list of all of them, given those not shown here yet. */
  chaptersLink?: (later: readonly number[]) => ReactNode;
  /** After that: real tasks. */
  bottom?: ReactNode;
}

export function LevelSelect({ levels, save, onPlay, monk, soFar, lead, practice, side, sideLabel, chaptersLink, bottom }: LevelSelectProps) {
  const chapters = [...new Set(levels.map((l) => l.chapter))];
  const allDone = pathDone(levels, save);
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
              {OPTIONAL_CHAPTERS.has(ch) && `${t.optional} · `}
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
                      <span className={level.newCommands.length > 0 ? 'level-keys' : 'level-keys level-tag'}>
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
    // An optional chapter that was left out does not end the row, but stays outside it.
    else if (!OPTIONAL_CHAPTERS.has(ch) || !levels.some((l) => l.chapter > ch && save.best[l.id])) break;
  }
  const grouped = doneLead.length >= 2 ? doneLead : [];
  const groupLevels = levels.filter((l) => grouped.includes(l.chapter));
  const groupDone = groupLevels.filter((l) => save.best[l.id]).length;
  const groupStars = groupLevels.reduce((n, l) => n + bestStars(l, save), 0);

  // Chapters past the next one are left to the page with all of them, while nothing in them can be played.
  const later: number[] = [];
  for (const ch of [...chapters].reverse()) {
    if (levels.some((l, i) => l.chapter === ch && isUnlocked(levels, i, save))) break;
    later.unshift(ch);
  }
  later.shift();
  const folded = later.length >= 2 ? later : [];

  /** From the map: unfold a chapter, and the row of finished ones around it. */
  const showChapter = (ch: number) => {
    const chapter = document.querySelector<HTMLDetailsElement>(`[data-testid="chapter-${ch}"]`);
    for (let d: Element | null | undefined = chapter; d; d = d.parentElement?.closest('details')) (d as HTMLDetailsElement).open = true;
    chapter?.querySelector('summary')?.focus({ preventScroll: true });
    chapter?.scrollIntoView({ block: 'center' });
  };

  return (
    <main className="select home" data-testid="level-select">
      <WayMap levels={levels} save={save} onChapter={showChapter} monk={monk}>
        {soFar}
      </WayMap>
      <div className="home-grid">
        <div className="home-path">
      {lead}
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
      {chaptersLink?.(folded)}

      {bottom}

        </div>
        {practice}
        {side && (
          <aside className="home-side" aria-label={sideLabel ?? t.sideLabel}>
            {side}
          </aside>
        )}
      </div>
    </main>
  );
}
