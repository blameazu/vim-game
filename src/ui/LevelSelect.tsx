import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Level } from '../core/types';
import { emptySave, exportSave, parseExport, type SaveData } from '../core/storage';
import type { LanguagePref, TextSize } from '../core/settings';
import { bestStars, cheatSheet, firstUnfinished, isUnlocked } from '../core/progress';
import { loc, strings } from '../i18n';
import { Stars } from './Stars';
import { CheatSheet } from './CheatSheet';

const t = strings.select;

export interface LevelSelectProps {
  levels: readonly Level[];
  save: SaveData;
  onPlay: (id: string) => void;
  onReplaceSave: (data: SaveData) => void;
  /** Across the top: the Continue button and overall progress. */
  lead?: ReactNode;
  /** The side column: daily puzzles, review, quests, kata, dojo. */
  side?: ReactNode;
  /** Panels shown after the chapters (real tasks). */
  bottom?: ReactNode;
  /** After the progress panel: the account and feedback forms. */
  settings?: ReactNode;
  onStats?: () => void;
  textSize?: TextSize;
  onTextSize?: (size: TextSize) => void;
  language?: LanguagePref;
  onLanguage?: (language: LanguagePref) => void;
}

type Confirm = { kind: 'reset' } | { kind: 'import'; data: SaveData } | null;

export function LevelSelect({ levels, save, onPlay, onReplaceSave, lead, side, bottom, settings, onStats, textSize, onTextSize, language, onLanguage }: LevelSelectProps) {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const chapters = [...new Set(levels.map((l) => l.chapter))];
  const allDone = levels.every((l) => save.best[l.id]);
  const nextIndex = allDone ? -1 : firstUnfinished(levels, save);
  // Finished chapters start folded; the chapter with the next level (and any unfinished one) starts open.
  const [openChapters, setOpenChapters] = useState<ReadonlySet<number>>(
    () => new Set(chapters.filter((ch) => levels[nextIndex]?.chapter === ch || !levels.filter((l) => l.chapter === ch).every((l) => save.best[l.id]))),
  );
  const toggleChapter = (ch: number, open: boolean) =>
    setOpenChapters((s) => {
      if (s.has(ch) === open) return s;
      const next = new Set(s);
      if (open) next.add(ch);
      else next.delete(ch);
      return next;
    });

  // Escape closes the confirm box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirm(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const doExport = () => {
    const blob = new Blob([exportSave(save)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vim-path-coach-progress.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMessage(t.exported);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const data = parseExport(await file.text());
    if (fileRef.current) fileRef.current.value = '';
    if (!data) setMessage(t.importBad);
    else setConfirm({ kind: 'import', data });
  };

  return (
    <main className="select home" data-testid="level-select">
      {lead}
      <div className="home-grid">
        <div className="home-path">
      {chapters.map((ch) => {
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
            <h2 id={`ch-${ch}`} className="panel-title">
              {ch}. {strings.chapters[ch] ?? ''}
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
                      <span className="level-locked">{t.locked}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </details>
        );
      })}

      {bottom}

      <CheatSheet entries={cheatSheet(levels, save)} />

      <section className="panel" aria-labelledby="progress-h">
        <h2 id="progress-h" className="panel-title">
          {t.progress}
        </h2>
        <div className="actions">
          {onStats && (
            <button type="button" className="btn btn-primary" onClick={onStats} data-testid="open-stats">
              {strings.home.stats}
            </button>
          )}
          <button type="button" className="btn" onClick={doExport} data-testid="export">
            {t.export}
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()} data-testid="import">
            {t.import}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            data-testid="import-file"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <button type="button" className="btn btn-danger" onClick={() => setConfirm({ kind: 'reset' })} data-testid="reset">
            {t.reset}
          </button>
        </div>
        {textSize && onTextSize && (
          <div className="actions" role="group" aria-labelledby="text-size-label">
            <span id="text-size-label">{t.textSize}:</span>
            <span className="segmented">
              {(['s', 'm', 'l'] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  className="btn"
                  aria-pressed={textSize === size}
                  onClick={() => onTextSize(size)}
                  data-testid={`text-size-${size}`}
                >
                  {t.sizes[size]}
                </button>
              ))}
            </span>
          </div>
        )}
        {language && onLanguage && (
          <div className="actions" role="group" aria-labelledby="language-label">
            <span id="language-label">{t.language}:</span>
            <span className="segmented">
              {(['auto', 'en', 'zh-TW'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  className="btn"
                  aria-pressed={language === l}
                  onClick={() => onLanguage(l)}
                  data-testid={`language-${l}`}
                  lang={l === 'auto' ? undefined : l}
                >
                  {t.languages[l]}
                </button>
              ))}
            </span>
          </div>
        )}
        {message && (
          <p className="dim" role="status">
            {message}
          </p>
        )}
        {confirm && (
          <div className="confirm" role="alertdialog" aria-labelledby="confirm-text" data-testid="confirm">
            <p id="confirm-text">{confirm.kind === 'reset' ? t.resetConfirm : t.importConfirm}</p>
            <div className="actions">
              <button
                type="button"
                className="btn btn-danger"
                data-testid="confirm-yes"
                onClick={() => {
                  if (confirm.kind === 'reset') {
                    onReplaceSave(emptySave());
                    setMessage(t.resetDone);
                  } else {
                    onReplaceSave(confirm.data);
                    setMessage(t.importDone);
                  }
                  setConfirm(null);
                }}
              >
                {confirm.kind === 'reset' ? t.resetYes : t.importYes}
              </button>
              <button type="button" className="btn" onClick={() => setConfirm(null)} autoFocus>
                {t.cancel}
              </button>
            </div>
          </div>
        )}
      </section>
      {settings}
      <p className="dim small">{t.keysHelp}</p>
        </div>
        {side && (
          <aside className="home-side" aria-label={t.sideLabel}>
            {side}
          </aside>
        )}
      </div>
    </main>
  );
}
