import { useMemo, useState } from 'react';
import type { SaveData } from '../core/storage';
import { cheatSheet, learnedSoFar } from '../core/progress';
import { BEYOND, DIFFERENCES, EDITORS, FIRST_STEPS, STARTER, TROUBLE, rowsFor, type EditorId, type GuideRow } from '../core/realVim';
import { loc, say as T, strings } from '../i18n';
import { LEVELS } from '../levels/outline';
import { GuidesLink } from './PageRows';
import { CodeText } from './CodeText';
import { whenToUse } from './whenToUse';
import '../styles/08-real-vim.css';

const EDITOR_KEY = 'vim-path-coach-editor';

function savedEditor(): EditorId {
  try {
    const id = localStorage.getItem(EDITOR_KEY);
    return EDITORS.find((e) => e.id === id)?.id ?? 'vim';
  } catch {
    return 'vim';
  }
}

function Rows({ rows }: { rows: readonly GuideRow[] }) {
  return (
    <dl className="guide-rows">
      {rows.map((r) => (
        <div key={r.id} data-testid={`guide-${r.id}`}>
          <dt>
            <CodeText text={loc(r.title)} />
          </dt>
          <dd>
            <CodeText text={loc(r.text)} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Starter({ editor }: { editor: EditorId }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const config = STARTER[editor];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(config.text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };
  return (
    <section className="panel" aria-labelledby="starter-h">
      <h2 id="starter-h" className="panel-title">
        {T('Settings to start with', '一開始用的設定')}
      </h2>
      <p>
        <CodeText text={loc(config.why)} />
      </p>
      <p className="small dim">
        <CodeText text={loc(config.file)} />
      </p>
      <pre className="share-text starter" data-testid="starter" tabIndex={0} aria-labelledby="starter-h">
        {config.text}
      </pre>
      <div className="actions">
        <button type="button" className="btn" onClick={() => void copy()} data-testid="starter-copy">
          {T('Copy', '複製')}
        </button>
        <span role="status" className="dim small">
          {status === 'copied' && T('Copied', '已複製')}
          {status === 'failed' && T('Could not copy. Select the text above.', '沒辦法複製，請選取上面的文字。')}
        </span>
      </div>
    </section>
  );
}

/** For the day a player opens a real editor: in and out, what differs, what to do when stuck, and their own commands. */
export function RealVimPage({ save, onBack }: { save: SaveData; onBack: () => void }) {
  const [editor, setEditor] = useState<EditorId>(savedEditor);
  const learned = useMemo(() => learnedSoFar(LEVELS, save), [save]);
  const entries = useMemo(() => cheatSheet(LEVELS, save), [save]);
  const chapters = [...new Set(entries.map((e) => e.chapter))];
  const choose = (id: EditorId) => {
    setEditor(id);
    try {
      localStorage.setItem(EDITOR_KEY, id);
    } catch {
      // The choice then lasts until the page closes.
    }
  };
  return (
    <main className="real-vim" data-testid="real-vim">
      <header className="game-header no-print">
        <button type="button" className="btn btn-quiet" onClick={onBack} data-testid="back">
          ← {strings.nav.levels}
        </button>
        <h1 className="game-title">{T('Use it in real Vim', '用在真正的 Vim')}</h1>
      </header>
      <fieldset className="editor-pick no-print">
        <legend>{T('Which editor will you use?', '你要用哪個編輯器？')}</legend>
        {EDITORS.map((e) => (
          <label key={e.id}>
            <input type="radio" name="editor" checked={editor === e.id} onChange={() => choose(e.id)} data-testid={`editor-${e.id}`} /> {e.name}
          </label>
        ))}
      </fieldset>
      <section className="panel no-print" aria-labelledby="first-h">
        <h2 id="first-h" className="panel-title">
          {T('In and out', '打開和離開')}
        </h2>
        <Rows rows={rowsFor(FIRST_STEPS, editor, learned)} />
      </section>
      <section className="panel no-print" aria-labelledby="differ-h">
        <h2 id="differ-h" className="panel-title">
          {T('Not the same as in the game', '和遊戲不一樣的地方')}
        </h2>
        <Rows rows={rowsFor(DIFFERENCES, editor, learned)} />
      </section>
      <section className="panel no-print" aria-labelledby="beyond-h">
        <h2 id="beyond-h" className="panel-title">
          {T('Worth learning there', '在那裡值得學的')}
        </h2>
        <p className="dim small">{T('Used every day, but the game cannot teach them: a browser keeps some of these keys, and there is only one short text here.', '每天都用得到，但遊戲教不了：有些鍵被瀏覽器拿走了，而且這裡只有一段短文字。')}</p>
        <Rows rows={rowsFor(BEYOND, editor, learned)} />
      </section>
      <section className="panel no-print" aria-labelledby="stuck-h">
        <h2 id="stuck-h" className="panel-title">
          {T('When something odd happens', '出現奇怪的狀況時')}
        </h2>
        <Rows rows={rowsFor(TROUBLE, editor, learned)} />
      </section>
      <div className="no-print">
        <Starter key={editor} editor={editor} />
      </div>
      <section className="panel print-sheet" aria-labelledby="sheet-h" data-testid="print-sheet">
        <h2 id="sheet-h" className="panel-title">
          {strings.cheat.heading}
        </h2>
        {entries.length === 0 ? (
          <p className="dim">{strings.cheat.empty}</p>
        ) : (
          <>
            <button type="button" className="btn no-print" onClick={() => window.print()} data-testid="print">
              {T('Print this list', '列印這張表')}
            </button>
            {entries.some((e) => e.keys.startsWith('<C-')) && (
              <p className="small dim">
                <CodeText text={T('`<C-r>` means: hold Ctrl and press r.', '`<C-r>` 的意思是按住 Ctrl 再按 r。')} />
              </p>
            )}
            {chapters.map((ch) => (
              <div key={ch} className="cheat-chapter">
                <h3 className="dim small">{strings.chapters[ch] ?? ''}</h3>
                <dl className="cheat-list">
                  {entries
                    .filter((e) => e.chapter === ch)
                    .map((e) => (
                      <div key={e.levelId + e.keys}>
                        <dt>
                          <kbd>{e.keys}</kbd>
                        </dt>
                        <dd>
                          {loc(e.description)}
                          {/* On paper the list stays short. */}
                          {whenToUse(e.keys) && (
                            <span className="dim no-print">
                              {' · '}
                              <CodeText text={whenToUse(e.keys)} />
                            </span>
                          )}
                        </dd>
                      </div>
                    ))}
                </dl>
              </div>
            ))}
          </>
        )}
      </section>
      <div className="no-print">
        <GuidesLink />
      </div>
    </main>
  );
}
