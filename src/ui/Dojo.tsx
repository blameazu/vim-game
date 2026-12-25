import { useLayoutEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { SaveData } from '../core/storage';
import type { Look } from '../core/settings';
import { AREAS, MAX_MASTERY, REWARDS, areaProgress, isRewardOpen, masteryOf, practiceDays, rankIn, xpOf, type GrowthChange, type RewardKind } from '../core/growth';
import { learnedSoFar } from '../core/progress';
import { ACHIEVEMENTS } from '../core/achievements';
import { reviewQueue } from '../core/review';
import { LEVELS, TASKS, levelById } from '../levels/outline';
import { say, strings } from '../i18n';
import { FirstStep } from './FirstStep';
import { pageStrings } from '../i18n/pages';
import { Monk } from './Monk';
import { openLevels } from './Home';
import { CodeText } from './CodeText';
import { questText } from './WeekQuests';
import { Badge, BeltPath } from './Badges';
import '../styles/10-profile.css';

const t = { ...strings.growth, ...pageStrings.dojo };
const a = pageStrings.achievements;
const dots = (level: number) => '★'.repeat(level) + '☆'.repeat(MAX_MASTERY - level);


/** Rank, belt and XP toward the next rank, with the monk unless pure terminal mode is on. */
export function MonkSummary({ save, look, terminal, pose = 'normal', scale = 5, children }: { save: SaveData; look: Look; terminal: boolean; pose?: 'normal' | 'insert'; scale?: number; children?: ReactNode }) {
  const xp = xpOf(save, LEVELS, TASKS);
  const r = rankIn(save, LEVELS, TASKS);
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
        {children}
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
  onBack: () => void;
  onPlay: (id: string) => void;
  /** There are accounts, and nobody is signed in. */
  canSignIn: boolean;
}

/** The growth tab of the player's page: the monk, command mastery, achievements and looks. */
export function Dojo({ save, today, look, terminal, onLook, onBack, onPlay, canSignIn }: DojoProps) {
  const [pose, setPose] = useState<'normal' | 'insert'>('normal');
  const xp = xpOf(save, LEVELS, TASKS);
  const r = rankIn(save, LEVELS, TASKS);
  const known = useMemo(() => learnedSoFar(LEVELS, save), [save]);
  const review = useMemo(() => new Set(reviewQueue(save, openLevels(save), levelById, today).filter((i) => !i.blind).map((i) => i.command)), [save, today]);

  // Vim keys on the dojo page: i for the Insert stance, Esc back to Normal, then home.
  // Listens as soon as the screen is drawn (layout effect): an ordinary effect runs later and loses a quick key.
  useLayoutEffect(() => {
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

  return (
    <div className="dojo" data-testid="dojo">
      <section className="block monk-block" aria-label={t.rank(r.rank)}>
        <MonkSummary save={save} look={look} terminal={terminal} pose={pose} scale={6}>
          {xp.total === 0 ? (
            <FirstStep what={say('Finish a level to earn your first XP. Every rank and belt starts there.', '過一關就有第一筆 XP，等級和腰帶都從這裡開始。')} onPlay={onPlay} canSignIn={canSignIn} />
          ) : (
            <dl className="xp-from" data-testid="xp-from">
              {(['levels', 'tasks', 'dailies', 'reviews', 'quests', 'kata'] as const).map((k) => (
                <div key={k}>
                  <dt>{t.from[k]}</dt>
                  <dd>{xp[k]} XP</dd>
                </div>
              ))}
            </dl>
          )}
          {!terminal && (
            <p className="dim small">
              {t.stances[pose]}{strings.stop}{t.stance}
            </p>
          )}
        </MonkSummary>
      </section>

      <section className="block" aria-labelledby="map-h" data-testid="dojo-map">
        <h2 id="map-h" className="block-title">
          {t.map}
        </h2>
        <p className="dim small">{t.mapHelp}</p>
        <div className="area-grid">
          {AREAS.map((area) => {
            const met = (c: string) => known.has(c) || masteryOf(save, c).uses > 0;
            const later = area.commands.filter((c) => !met(c));
            return (
            <section key={area.id} className="area" aria-labelledby={`area-${area.id}`} data-testid={`area-${area.id}`}>
              <h3 id={`area-${area.id}`} className="area-title">
                {t.areas[area.id]} <span className="dim small">{t.areaDone(areaPercent(areaProgress(save, area)))}</span>
              </h3>
              {later.length < area.commands.length && (
                <ul className="skill-list">
                  {area.commands.filter(met).map((c) => {
                    const m = masteryOf(save, c);
                    const detail = m.next === null ? t.mastered : t.nextUse(m.uses, m.next);
                    return (
                      <li key={c} data-testid={`skill-${c}`}>
                        <code className="skill-key">{c === 'count' ? '3w' : c}</code>{' '}
                        <span role="img" aria-label={t.mastery(m.level)} className="skill-dots">
                          {dots(m.level)}
                        </span>{' '}
                        {!(review.has(c) && m.next === null) && <span className="small dim">{detail}</span>}
                        {review.has(c) && <span className="tag small"> {t.review}</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
              {later.length > 0 && (
                // One line for all of them: a row each made the page long and said nothing.
                <p className="skill-later" data-testid={`later-${area.id}`}>
                  <span className="dim small">{t.notLearned}</span>{' '}
                  {later.map((c) => (
                    <code key={c}>{c === 'count' ? '3w' : c}</code>
                  ))}
                </p>
              )}
            </section>
            );
          })}
        </div>
      </section>

      <BeltPath belt={r.belt} days={practiceDays(save)} text={{ ...t.beltPath, names: t.belts }} />

      <section className="block" aria-labelledby="ach-h" data-testid="achievements">
        <h2 id="ach-h" className="block-title">
          {a.heading} <span className="dim small">{a.count(save.growth.achieved.length, ACHIEVEMENTS.length)}</span>
        </h2>
        {(['path', 'chapters', 'daily', 'dojo'] as const).map((group) => (
          <div key={group} className="ach-group">
            <h3 className="area-title">{a.groups[group]}</h3>
            <ul className="ach-list">
              {ACHIEVEMENTS.filter((x) => x.group === group).map((x) => {
                const got = save.growth.achieved.includes(x.id);
                const [name, how] = a.list[x.id] ?? [x.id, ''];
                return (
                  <li key={x.id} className={got ? 'ach got' : 'ach dim'} data-testid={`ach-${x.id}`} data-earned={got}>
                    <Badge id={x.id} earned={got} />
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

      <section className="block" aria-labelledby="rewards-h" data-testid="rewards">
        <h2 id="rewards-h" className="block-title">
          {t.rewards}
        </h2>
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
      </section>
    </div>
  );
}

/** A whole percent, at least 1 once anything is mastered, so a first step does not read as 0%. */
function areaPercent(p: number): number {
  return p > 0 ? Math.max(1, Math.round(p * 100)) : 0;
}

/** What this play gave: XP, a new rank or belt, and commands whose mastery went up. */
export function GrowthNote({ change, earned, quests, save, look, terminal }: { change: GrowthChange; earned: readonly string[]; quests: readonly string[]; save: SaveData; look: Look; terminal: boolean }) {
  const r = rankIn(save, LEVELS, TASKS);
  const belt = t.belts[r.belt] ?? r.belt;
  const nameOf = (id: string) => a.list[id]?.[0] ?? id;
  // The first step only says that the command was used, and the level just did.
  const better = change.mastery.filter((m) => m.level > 1);
  // Nothing gained: one line, not a panel with a picture.
  if (change.xp === 0 && change.rankAfter === change.rankBefore && !quests.length && !earned.length && !change.mastery.length)
    return (
      <p className="dim small" data-testid="growth-note">
        {t.noXp}
      </p>
    );
  return (
    <section className="panel growth-note" aria-label={t.heading} data-testid="growth-note">
      {!terminal && (
        <div className={`dojo-stage dojo-${look.dojo}`}>
          {/* The monk jumps for joy on a rank up or a new achievement. */}
          <div className={change.rankAfter > change.rankBefore || earned.length > 0 ? 'monk-cheer' : undefined}>
            <Monk pose={change.xp > 0 || change.rankAfter > change.rankBefore ? 'cheer' : 'normal'} gi={look.gi} belt={r.belt} scale={3} label={t.monkLabel(r.rank, belt)} />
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
            {/* The bar fills by what this play gave; after a rank up it starts empty. The numbers are in the text. */}
            <span className="xp-track" aria-hidden="true">
              <span
                className="xp-fill"
                style={{ '--from': change.rankAfter > change.rankBefore ? 0 : Math.max(0, r.into - change.xp) / r.span, '--to': r.into / r.span } as CSSProperties}
              />
            </span>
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
        {earned.length === 1 && (
          <p className="achievement-new celebrate" data-testid="achievement-new">
            <Badge id={earned[0]!} earned scale={3} /> <strong>{a.newOne}</strong> {nameOf(earned[0]!)} <span className="dim small">· <CodeText text={a.list[earned[0]!]?.[1] ?? ''} /></span>
          </p>
        )}
        {/* Several at once: their names on one line. What each is for stands on the player's page. */}
        {earned.length > 1 && (
          <p className="achievement-new celebrate" data-testid="achievement-new">
            <strong>{a.newOnes}</strong>
            {earned.map((id) => (
              <span key={id} title={a.list[id]?.[1]}>
                {' '}
                <Badge id={id} earned scale={2} /> {nameOf(id)}
              </span>
            ))}
          </p>
        )}
        {better.map((m) => (
          <p key={m.command} className="small" data-testid="mastery-up">
            <CodeText text={t.masteryUp(m.command, m.level)} />
          </p>
        ))}
        {better.length > 0 && Object.values(save.growth.uses).every((u) => u.length < 3) && <p className="dim small">{t.masteryWhy}</p>}
      </div>
    </section>
  );
}
