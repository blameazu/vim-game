import { ladderOf, openCommands, openEdits, settled, skillView, type EndlessData, type Track } from '../../core/endless';
import { EDIT_NEEDS, editLearned, type EditSkill } from '../../core/endlessData';
import { chapterOf } from '../chapterOf';
import { keepFocus, label, secs, t } from './shared';

export interface SkillsProps {
  data: EndlessData;
  track: Track;
  /** The move the player chose to practice. */
  pinned: string | null;
  /** The move of this round. */
  focus: string;
  onPin: (command: string) => void;
  /** Commands the main path has taught so far (stage 87). */
  learned?: ReadonlySet<string> | undefined;
}

/** The moves (or edits) that are open, how well each goes, and what comes next. Clicking one pins it. */
export function Skills({ data, track, pinned, focus, onPin, learned }: SkillsProps) {
  const ladder = ladderOf(track);
  const open = track === 'move' ? openCommands(data) : openEdits(data);
  return (
    <section className="panel" aria-labelledby="skills-h" data-testid="endless-skills">
      <h2 id="skills-h" className="panel-title">
        {track === 'edit' ? t.editSkillsHeading : t.skillsHeading}
      </h2>
      <p className="dim small">
        {track === 'edit' ? t.editSkillsHelp : t.skillsHelp} {t.pinHelp}
      </p>
      <ul className="endless-skills">
        {ladder.slice(0, open.length + 1).map((c, i) => {
          const isOpen = i < open.length;
          const v = skillView(data, c);
          const pct = Math.round(v.mastery * 100);
          const done = isOpen && settled(data, c);
          // The next edit may wait for the main path to teach it (stage 87): say which chapter does.
          const waits = !isOpen && i === open.length && track === 'edit' && learned && !editLearned(c, learned) ? Math.max(...(EDIT_NEEDS[c as EditSkill] ?? []).filter((k) => !learned.has(k)).map((k) => chapterOf(k) ?? 0)) : null;
          // Each open move's time per key (stage 114): it keeps falling after mastery, and that is the progress a quick player sees.
          const speed = isOpen && v.msPerKey !== null ? t.seconds(secs(v.msPerKey)) : null;
          const state = !isOpen ? (waits !== null ? t.afterChapter(waits) : i === open.length ? t.next : t.locked) : done ? (speed ?? t.mastered) : speed ? `${pct}% · ${speed}` : `${pct}%`;
          const detail = v.efficiency !== null && v.msPerKey !== null ? t.skillDetail(Math.round(v.efficiency * 100), (v.msPerKey / 1000).toFixed(1)) : '';
          const body = (
            <>
              <kbd>{label(c)}</kbd>
              <span className="meter" aria-hidden="true">
                <span style={{ width: `${isOpen ? (done ? 100 : pct) : 0}%` }} />
              </span>
              <span className="skill-state">
                {done ? '✓ ' : ''}
                {done && speed && <span className="visually-hidden">{t.mastered} </span>}
                {state}
                {pinned === c && ` · ${t.pinned}`}
              </span>
            </>
          );
          return (
            <li key={c} title={detail || undefined} className={`skill${isOpen ? '' : ' skill-locked'}${done ? ' skill-done' : ''}${c === focus ? ' skill-focus' : ''}`} data-testid={`skill-${c}`}>
              {isOpen ? (
                <button
                  type="button"
                  className="skill-btn"
                  aria-pressed={pinned === c}
                  onMouseDown={keepFocus}
                  onClick={() => onPin(c)}
                  data-testid={`pin-${c}`}
                >
                  {body}
                </button>
              ) : (
                <span className="skill-body">{body}</span>
              )}
            </li>
          );
        })}
      </ul>
      {ladder.length > open.length + 1 && (
        <p className="dim small" data-testid="endless-later">
          {t.later(ladder.length - open.length - 1)}
        </p>
      )}
    </section>
  );
}
