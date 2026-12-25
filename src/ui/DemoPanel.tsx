import { memo, useEffect, useMemo, useState } from 'react';
import type { CommandIntro } from '../core/types';
import { SCREEN_ROWS } from '../core/motions';
import { demoCommands, demoSteps, type DemoFrame, type DemoStep } from '../core/demo';
import type { Demo } from '../levels/demos';
import { recordFrames } from '../editor/engine';
import { loc, say, strings } from '../i18n';
import { pageStrings } from '../i18n/pages';
import { CodeText } from './CodeText';
import { commandText } from './commandText';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/** Demonstrations that ran by themselves since the page opened: starting a level over does not run one again. */
const played = new Set<string>();

function record(demo: Demo): DemoFrame[] {
  const selected: DemoFrame['selected'][] = [];
  const frames = recordFrames({ text: [...demo.text], start: demo.start, editable: true, ...(demo.clipboard === undefined ? {} : { clipboard: demo.clipboard }) }, demo.groups.flat(), (engine) => {
    const showing = engine.mode().startsWith('visual') || engine.mode() === 'confirm';
    selected.push(showing ? engine.view.state.selection.ranges.map((r) => ({ from: r.from, to: r.to })) : []);
  });
  return frames.map((f, i) => ({ ...f, selected: selected[i]! }));
}

/** From this many lines on, the keys stand beside the text, if the text and the longest command are no wider than this. */
const SIDE_ROWS = 3;
const SIDE_CHARS = 16;
const SIDE_KEYS = 12;

/** After this many demonstrations in a row were cut short, the rest of the visit waits for the button. */
const ENOUGH = 3;
let cutShort = 0;

function DemoText({ step, rows, cols, small }: { step: DemoStep; rows: number; cols: number; small: boolean }) {
  const { frame, marks, top } = step;
  return (
    <pre className={small ? 'demo-text demo-small' : 'demo-text'} style={{ minHeight: `calc(${rows}lh + 2 * var(--space-2) + 2px)`, minWidth: `min(100%, ${cols}ch + 2 * var(--space-3) + 2px)` }}>
      {frame.text.map((line, ln) => small && (ln < top || ln >= top + SCREEN_ROWS) ? null : (
        <div key={ln}>
          {[...line, ' '].map((c, ch) => {
            const cursor = ln === frame.cursor.line && ch === frame.cursor.ch && frame.mode !== 'prompt' && frame.mode !== 'confirm';
            if (ch === line.length && !cursor) return null;
            const mark = marks[ln]?.find((m) => ch >= m.from && ch < m.to)?.mark;
            const cls = [cursor ? (frame.mode === 'insert' ? 'r-cursor-insert' : 'r-cursor') : '', mark ? `demo-${mark}` : ''].join(' ').trim();
            return (
              <span key={ch} className={cls || undefined}>
                {c}
              </span>
            );
          })}
          {line === '' && ' '}
        </div>
      ))}
      {frame.wq && <div className="replay-prompt">{say('✓ saved and closed', '✓ 存好、關閉了')}</div>}
      {frame.prompt !== undefined && <div className="replay-prompt">{frame.prompt}{frame.mode === 'prompt' && '▏'}</div>}
    </pre>
  );
}

export interface DemoPanelProps {
  levelId: string;
  demo: Demo;
  newCommands: readonly CommandIntro[];
  /** Run once by itself. Off for a level that is finished already: the player knows the command. */
  auto: boolean;
  /** The player has begun: nothing else may move now. */
  playing: boolean;
}

/**
 * The new command acted out on a small text of its own, beside the words that describe it. It runs once, ends by
 * itself, and can be skipped or run again. Its room never changes, so the editor below stays where it is.
 */
export const DemoPanel = memo(function DemoPanel({ levelId, demo, newCommands, auto, playing }: DemoPanelProps) {
  const reduced = usePrefersReducedMotion();
  // Recorded while drawing, before the level's own editor exists: Vim's registers and last search are shared.
  const [{ steps, captions, main, rows, cols }] = useState(() => {
    const frames = record(demo);
    const steps = demoSteps(demo.groups, frames);
    const commands = demoCommands(demo.groups, frames);
    const own = new Map(newCommands.map((c) => [c.keys === '1-9' ? 'count' : c.keys, loc(c.description)]));
    // d, c and y on a selection: say what they do, not once more what selected it.
    const onSelection: Record<string, string> = {
      d: say('deletes what is selected', '刪掉選取的文字'),
      c: say('deletes what is selected and starts Insert mode', '刪掉選取的文字，進入 Insert 模式'),
      y: say('copies what is selected', '複製選取的文字'),
    };
    const captions = commands.map((parts, i) => {
      const before = frames[demo.groups.slice(0, i).flat().length]!;
      const said = before.mode.startsWith('visual') && onSelection[demo.groups[i]!.join('')];
      if (said) return said;
      const part = parts.find((p) => own.has(p)) ?? parts.find((p) => p !== 'count' && commandText(p) !== '');
      return part ? (own.get(part) ?? commandText(part)) : '';
    });
    // What to say while nothing moves: the command this level is about.
    const main = Math.max(0, commands.findIndex((parts) => parts.some((p) => own.has(p))));
    // The widest and the tallest moment decide the room, from the start.
    const rows = demo.scroll ? SCREEN_ROWS : Math.max(...steps.map((s) => s.frame.text.length + (s.frame.prompt === undefined && !s.frame.wq ? 0 : 1)));
    const cols = 1 + Math.max(...steps.flatMap((s) => [...s.frame.text, s.frame.prompt ?? ''].map((line) => line.length)));
    return { steps, captions, main, rows, cols };
  });
  const end = steps.length - 1;
  const [at, setAt] = useState(0);
  const [running, setRunning] = useState(() => auto && !reduced && !played.has(levelId) && cutShort < ENOUGH);
  const [seen, setSeen] = useState(running);

  useEffect(() => {
    if (!running) return;
    played.add(levelId);
    if (at >= end) {
      setRunning(false);
      return;
    }
    const id = window.setTimeout(() => {
      if (at + 1 === end) cutShort = 0;
      setAt(at + 1);
    }, steps[at]!.ms);
    return () => window.clearTimeout(id);
  }, [running, at, end, steps, levelId]);

  const skip = () => {
    if (at < end) cutShort++;
    setAt(end);
  };
  useEffect(() => {
    if (playing && running) skip();
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = steps[at]!;
  const describe = useMemo(() => {
    const line = (s: DemoStep) => s.frame.text.join(' / ');
    return say(
      `Before: ${line(steps[0]!)}. Keys: ${demo.groups.map((g) => g.join('')).join(' ')}. After: ${line(steps[end]!)}.`,
      `原本：${line(steps[0]!)}。按鍵：${demo.groups.map((g) => g.join('')).join(' ')}。結果：${line(steps[end]!)}。`,
    );
  }, [demo, steps, end]);
  // While text is typed, the last command's words stay.
  const caption = step.group >= 0 ? captions.reduce((last, c, i) => (c !== '' && i <= step.group ? i : last), main) : main;

  return (
    <figure className="demo" data-testid="demo" data-state={running ? 'running' : at === end ? 'end' : 'start'} aria-label={say('Demo', '示範')}>
      <figcaption className="demo-head">
        <span className="panel-title">
          {say('Demo', '示範')}
          {demo.clipboard !== undefined && ` · ${pageStrings.game.clipboard}${strings.colon}${demo.clipboard.trim()}`}
        </span>
        <button
          type="button"
          className="btn btn-quiet small"
          onMouseDown={keepFocus}
          onClick={() => {
            if (running) return skip();
            cutShort = 0;
            setSeen(true);
            setAt(0);
            setRunning(true);
          }}
          data-testid="demo-button"
        >
          {running ? say('Skip', '跳過') : seen ? say('↻ Again', '↻ 再看一次') : say('▷ Play', '▷ 播放')}
        </button>
      </figcaption>
      <p className="visually-hidden">{describe}</p>
      <div aria-hidden="true" className={rows >= SIDE_ROWS && cols <= SIDE_CHARS && demo.groups.every((g) => g.join('').length <= SIDE_KEYS) ? 'demo-body demo-side' : 'demo-body'}>
        <DemoText step={step} rows={rows} cols={cols} small={!!demo.scroll} />
        <div>
          <div className="demo-keys">
            {demo.groups.map((g, i) => (
              <kbd key={i} className={i === step.group ? 'demo-now' : i > step.group ? 'demo-later' : undefined}>
                {g.join('')}
              </kbd>
            ))}
          </div>
          {/* Every caption keeps its room, so the tallest one decides the height from the start. */}
          <div className="demo-captions">
            {captions.map((c, i) => (
              <p key={i} className={i === caption ? 'small' : 'small demo-off'}>
                <CodeText text={c} />
              </p>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
});
