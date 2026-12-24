import { memo, useEffect, useMemo, useState } from 'react';
import type { CommandIntro } from '../core/types';
import { demoCommands, demoSteps, type DemoFrame, type DemoStep } from '../core/demo';
import type { Demo } from '../levels/demos';
import { recordFrames } from '../editor/engine';
import { loc, say } from '../i18n';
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

function DemoText({ step, rows }: { step: DemoStep; rows: number }) {
  const { frame, marks } = step;
  return (
    <pre className="demo-text" style={{ minHeight: `calc(${rows}lh + 2 * var(--space-2))` }}>
      {frame.text.map((line, ln) => (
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
  const [{ steps, captions, main, rows }] = useState(() => {
    const steps = demoSteps(demo.groups, record(demo));
    const own = new Map(newCommands.map((c) => [c.keys === '1-9' ? 'count' : c.keys, loc(c.description)]));
    const captions = demoCommands(demo.groups).map((parts) => {
      const part = parts.find((p) => own.has(p)) ?? [...parts].reverse().find((p) => commandText(p) !== '');
      return part ? (own.get(part) ?? commandText(part)) : '';
    });
    // What to say while nothing moves: the command this level is about.
    const main = Math.max(0, demoCommands(demo.groups).findIndex((parts) => parts.some((p) => own.has(p))));
    return { steps, captions, main, rows: Math.max(...steps.map((s) => s.frame.text.length + (s.frame.prompt === undefined ? 0 : 1))) };
  });
  const end = steps.length - 1;
  const [at, setAt] = useState(0);
  const [running, setRunning] = useState(() => auto && !reduced && !played.has(levelId));
  const [seen, setSeen] = useState(running);

  useEffect(() => {
    if (!running) return;
    played.add(levelId);
    if (at >= end) {
      setRunning(false);
      return;
    }
    const id = window.setTimeout(() => setAt(at + 1), steps[at]!.ms);
    return () => window.clearTimeout(id);
  }, [running, at, end, steps, levelId]);

  const skip = () => setAt(end);
  useEffect(() => {
    if (playing && running) setAt(end);
  }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = steps[at]!;
  const describe = useMemo(() => {
    const line = (s: DemoStep) => s.frame.text.join(' / ');
    return say(
      `Before: ${line(steps[0]!)}. Keys: ${demo.groups.map((g) => g.join('')).join(' ')}. After: ${line(steps[end]!)}.`,
      `原本：${line(steps[0]!)}。按鍵：${demo.groups.map((g) => g.join('')).join(' ')}。結果：${line(steps[end]!)}。`,
    );
  }, [demo, steps, end]);
  // While the player's text is typed, the last command's words stay.
  const caption = running && step.group >= 0 ? captions.reduce((last, c, i) => (c !== '' && i <= step.group ? i : last), main) : main;

  return (
    <figure className="demo" data-testid="demo" data-state={running ? 'running' : at === end ? 'end' : 'start'} aria-label={say('Demo', '示範')}>
      <figcaption className="demo-head">
        <span className="panel-title">{say('Demo', '示範')}</span>
        <button
          type="button"
          className="btn btn-quiet small"
          onMouseDown={keepFocus}
          onClick={() => {
            if (running) return skip();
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
      <div aria-hidden="true">
        <DemoText step={step} rows={rows} />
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
    </figure>
  );
});
