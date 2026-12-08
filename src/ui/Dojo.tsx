import { useEffect, useMemo, useState } from 'react';
import type { SaveData } from '../core/storage';
import type { Look } from '../core/settings';
import { AREAS, MAX_MASTERY, REWARDS, areaProgress, isRewardOpen, masteryOf, rankOf, xpOf, type GrowthChange, type RewardKind } from '../core/growth';
import { learnedSoFar } from '../core/progress';
import { ACHIEVEMENTS } from '../core/achievements';
import { reviewQueue } from '../core/review';
import { LEVELS, TASKS, levelById } from '../levels';
import { strings } from '../i18n';
import { Monk } from './Monk';
import { openLevels } from './Home';
import { CodeText } from './CodeText';
import { questText } from './WeekQuests';

const t = strings.growth;
const a = strings.achievements;
const dots = (level: number) => '★'.repeat(level) + '☆'.repeat(MAX_MASTERY - level);


/** Rank, belt and XP toward the next rank, with the monk unless pure terminal mode is on. */
export function MonkSummary({ save, look, terminal, pose = 'normal', scale = 5 }: { save: SaveData; look: Look; terminal: boolean; pose?: 'normal' | 'insert'; scale?: number }) {
  const xp = xpOf(save, LEVELS, TASKS);
  const r = rankOf(xp.total);
  const belt = t.belts[r.belt] ?? r.belt;
  return (
    <div className="monk-summary" data-testid="monk-summary">
      {!terminal && (
        <div className={`dojo-stage dojo-${look.dojo}`} data-testid="dojo-stage">
          <Monk pose={pose} gi={look.gi} belt={r.belt} scale={scale} label={t.monkLabel(r.rank, belt)} />
        </div>
      )}
      <div className="monk-stats">
        <p className="monk-rank" data-testid="rank">
          <strong>{t.rank(r.rank)}</strong> · <span className={`belt-name belt-${r.belt}`}>{belt}</span>
        </p>
        <div className="xp-bar" aria-hidden="true">
          <span style={{ width: `${Math.round((r.into / r.span) * 100)}%` }} />
        </div>
        <p className="dim small" data-testid="xp">
          {t.toNext(r.into, r.span)} · {t.total(xp.total)}
        </p>
      </div>
    </div>
  );
}

export interface DojoProps {
  save: SaveData;
  today: string;
  look: Look;
  terminal: boolean;
  onLook: (look: Look) => void;
  onTerminal: (on: boolean) => void;
  onBack: () => void;
}

export function Dojo({ save, today, look, terminal, onLook, onTerminal, onBack }: DojoProps) {
  const [pose, setPose] = useState<'normal' | 'insert'>('normal');
  const xp = xpOf(save, LEVELS, TASKS);
  const r = rankOf(xp.total);
  const known = useMemo(() => learnedSoFar(LEVELS, save), [save]);
  const review = useMemo(() => new Set(reviewQueue(save, openLevels(save), levelById, today).map((i) => i.command)), [save, today]);

  // Vim keys on the dojo page: i for the Insert stance, Esc back to Normal, then home.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      if (e.key === 'i') setPose('insert');
      else if (e.key === 'Escape') {
        if (pose === 'insert') setPose('normal');
        else onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pose, onBack]);

  const choose = (kind: RewardKind, id: string) => onLook({ ...look, [kind]: id });
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <main className="dojo" data-testid="dojo">
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onBack} data-testid="dojo-back">
          {t.back}
        </button>
        <h1 className="game-title">{t.heading}</h1>
      </header>

      <section className="panel" aria-labelledby="monk-h">
        <h2 id="monk-h" className="panel-title">
          {terminal ? t.rank(r.rank) : t.stances[pose]}
        </h2>
        <MonkSummary save={save} look={look} terminal={terminal} pose={pose} scale={8} />
        {!terminal && <p className="dim small">{t.stance}</p>}
        <ul className="plain-list small" data-testid="xp-from">
          {(['levels', 'tasks', 'dailies', 'reviews', 'quests', 'kata'] as const).map((k) => (
            <li key={k}>
              {t.from[k]}: {xp[k]} XP
            </li>
          ))}
        </ul>
        <p className="dim small">{t.xpHelp}</p>
      </section>

      <section className="panel" aria-labelledby="map-h" data-testid="dojo-map">
        <h2 id="map-h" className="panel-title">
          {t.map}
        </h2>
        <p className="dim small">{t.mapHelp}</p>
        <div className="area-grid">
          {AREAS.map((area) => (
            <section key={area.id} className="area" aria-labelledby={`area-${area.id}`} data-testid={`area-${area.id}`}>
              <h3 id={`area-${area.id}`} className="area-title">
                {t.areas[area.id]} <span className="dim small">{t.areaDone(Math.round(areaProgress(save, area) * 100))}</span>
              </h3>
              <ul className="skill-list">
                {area.commands.map((c) => {
                  const m = masteryOf(save, c);
                  const met = known.has(c) || m.uses > 0;
                  const detail = !met ? t.notLearned : m.next === null ? t.mastered : t.nextUse(m.uses, m.next);
                  return (
                    <li key={c} className={met ? undefined : 'dim'} data-testid={`skill-${c}`}>
                      <code className="skill-key">{c === 'count' ? '3w' : c}</code>{' '}
                      <span aria-label={t.mastery(m.level)} className="skill-dots">
                        {met ? dots(m.level) : '·····'}
                      </span>{' '}
                      <span className="small dim">{detail}</span>
                      {review.has(c) && <span className="tag small"> {t.review}</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </section>

      <section className="panel" aria-labelledby="ach-h" data-testid="achievements">
        <h2 id="ach-h" className="panel-title">
          {a.heading} <span className="dim small">{a.count(save.growth.achieved.length, ACHIEVEMENTS.length)}</span>
        </h2>
        <p className="dim small">{a.help}</p>
        {(['path', 'chapters', 'daily', 'dojo'] as const).map((group) => (
          <div key={group} className="ach-group">
            <h3 className="area-title">{a.groups[group]}</h3>
            <ul className="ach-list">
              {ACHIEVEMENTS.filter((x) => x.group === group).map((x) => {
                const got = save.growth.achieved.includes(x.id);
                const [name, how] = a.list[x.id] ?? [x.id, ''];
                return (
                  <li key={x.id} className={got ? 'ach got' : 'ach dim'} data-testid={`ach-${x.id}`} data-earned={got}>
                    <span aria-hidden="true" className="ach-mark">{got ? '✓' : '·'}</span> <strong>{name}</strong>
                    {!got && <span className="visually-hidden"> ({a.locked})</span>}
                    <span className="small ach-how">
                      <CodeText text={how} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      <section className="panel" aria-labelledby="rewards-h" data-testid="rewards">
        <h2 id="rewards-h" className="panel-title">
          {t.rewards}
        </h2>
        <p className="dim small">{t.rewardsHelp}</p>
        {(Object.keys(REWARDS) as RewardKind[]).map((kind) => (
          <div key={kind} className="reward-row" role="group" aria-labelledby={`reward-${kind}`}>
            <span id={`reward-${kind}`} className="reward-kind">
              {t.kinds[kind]}:
            </span>
            <span className="reward-options">
              {REWARDS[kind].map((item) => {
                const open = isRewardOpen(kind, item.id, r.rank);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`btn reward reward-${kind}-${item.id}`}
                    aria-pressed={look[kind] === item.id}
                    disabled={!open}
                    onClick={() => choose(kind, item.id)}
                    data-testid={`reward-${kind}-${item.id}`}
                  >
                    <span className="swatch" aria-hidden="true" />
                    {t.names[item.id] ?? item.id}
                    {!open && <span className="small"> ({t.lockedAt(item.rank)})</span>}
                  </button>
                );
              })}
            </span>
          </div>
        ))}
        <label className="terminal-toggle">
          <input type="checkbox" checked={terminal} onChange={(e) => onTerminal(e.target.checked)} data-testid="terminal-mode" /> {t.terminal}
          <span className="dim small"> · {t.terminalHelp}</span>
        </label>
      </section>
    </main>
  );
}

/** The dojo on the home screen: rank, XP and a way in. */
export function DojoCard({ save, look, terminal, onOpen }: { save: SaveData; look: Look; terminal: boolean; onOpen: () => void }) {
  return (
    <section className="side-block" aria-labelledby="dojo-card-h" data-testid="dojo-card">
      <h2 id="dojo-card-h" className="panel-title">
        {t.heading}
      </h2>
      <MonkSummary save={save} look={look} terminal={terminal} scale={3} />
      <div className="actions">
        <button type="button" className="btn" onClick={onOpen} data-testid="open-dojo">
          {t.open} →
        </button>
      </div>
    </section>
  );
}

/** What this play gave: XP, a new rank or belt, and commands whose mastery went up. */
export function GrowthNote({ change, earned, quests, save, look, terminal }: { change: GrowthChange; earned: readonly string[]; quests: readonly string[]; save: SaveData; look: Look; terminal: boolean }) {
  const r = rankOf(xpOf(save, LEVELS, TASKS).total);
  const belt = t.belts[r.belt] ?? r.belt;
  return (
    <section className="panel growth-note" aria-label={t.heading} data-testid="growth-note">
      {!terminal && (
        <div className={`dojo-stage dojo-${look.dojo}`}>
          {/* The monk jumps for joy on a rank up or a new achievement. */}
          <div className={change.rankAfter > change.rankBefore || earned.length > 0 ? 'monk-cheer' : undefined}>
            <Monk pose={change.rankAfter > change.rankBefore ? 'insert' : 'normal'} gi={look.gi} belt={r.belt} scale={3} label={t.monkLabel(r.rank, belt)} />
          </div>
        </div>
      )}
      <div>
        {change.xp > 0 ? (
          <p>
            <span className="xp-gain" data-testid="xp-gain">
              {t.gained(change.xp)}
            </span>{' '}
            <span className="dim small">{t.toNext(r.into, r.span)}</span>
          </p>
        ) : (
          <p className="dim small">{t.noXp}</p>
        )}
        {change.rankAfter > change.rankBefore && (
          <p data-testid="rank-up" className="celebrate">
            <strong>{t.rankUp(change.rankAfter, change.beltChanged ? belt : null)}</strong>
          </p>
        )}
        {quests.map((key) => {
          const id = key.slice(key.indexOf('|') + 1);
          const q = save.growth.week?.quests.find((x) => x.id === id);
          return (
            <p key={key} className="small celebrate" data-testid="quest-finished">
              ✓ <CodeText text={strings.quests.finished(q ? questText(q) : id)} />
            </p>
          );
        })}
        {earned.map((id) => {
          const [name, how] = a.list[id] ?? [id, ''];
          return (
            <p key={id} className="achievement-new celebrate" data-testid="achievement-new">
              <strong>{a.newOne}</strong> {name} <span className="dim small">· <CodeText text={how} /></span>
            </p>
          );
        })}
        {change.mastery.map((m) => (
          <p key={m.command} className="small" data-testid="mastery-up">
            <CodeText text={t.masteryUp(m.command, m.level)} />
          </p>
        ))}
      </div>
    </section>
  );
}
