import { useCallback, useEffect, useRef, useState } from 'react';
import type { LevelInfo } from '../core/types';
import type { SaveData } from '../core/storage';
import { RouteMap } from './MapScreen';
import type { LevelBoard, ProgressBoard } from '../core/cloud';
import { useLoad, type Load } from './useLoad';
import { loc, say, strings } from '../i18n';
import type { Cloud } from './useCloud';
import { utcDate } from '../core/daily';
import { GOLF_AFTER, golfForDate } from '../levels/golf';
import { isPast } from '../core/progress';
import { finishedLevels } from '../core/scores';
import { keyRanks } from '../core/levelBoard';
import { standing, type StandRow } from '../core/standing';
import { ACCOUNT_SCREEN, PageLink, type Go } from './NavBar';
import '../styles/10-leaderboard.css';

const t = strings.board;

/** A fewest-keys table, and the player's own place when they are below it. */
function KeysTable({ data, me, testid }: { data: LevelBoard; me: string | null; testid: string }) {
  const ranks = keyRanks(data.rows);
  return (
    <>
      {data.rows.length === 0 ? (
        <p className="dim">{t.empty}</p>
      ) : (
        <table className="board-table" data-testid={testid}>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">{t.player}</th>
              <th scope="col">{t.keys}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={r.username} aria-current={r.username === me ? 'true' : undefined}>
                <td>{ranks[i]}</td>
                <td>{r.username}</td>
                <td>{r.keys}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data.me && !data.rows.some((r) => r.username === me) && (
        <p data-testid={`${testid}-me`}>{data.me.rank === 1 ? t.shareFirst(data.me.keys) : data.me.rank === null ? t.myKeys(data.me.keys) : t.myPlace(data.me.rank, data.me.keys)}</p>
      )}
    </>
  );
}

/** One line for all the tables of the page: they come from the same server, and fail together. */
function Status({ loads, onRetry }: { loads: readonly (Load<unknown> | null)[]; onRetry: () => void }) {
  const [asked, setAsked] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const failed = loads.find((v) => v?.state === 'error');
  const loading = loads.some((v) => v?.state === 'loading');
  const offline = failed?.state === 'error' && failed.offline;
  useEffect(() => {
    if (!offline) return;
    window.addEventListener('online', onRetry);
    return () => window.removeEventListener('online', onRetry);
  }, [offline, onRetry]);
  useEffect(() => {
    if (failed || loading || !asked) return;
    // It worked, and the button goes: a player on the keyboard goes on from the top of the page.
    if (document.activeElement === button.current) document.querySelector<HTMLElement>('.board h1')?.focus();
    setAsked(false);
  }, [failed, loading, asked]);
  if (!failed && !loading && !asked) return null;
  return (
    <div className="board-status" data-testid="board-status">
      <p className={failed ? 'form-error' : 'dim'} role="status">
        {failed ? (offline ? t.offline : t.error) : t.loading}
      </p>
      {(failed || asked) && (
        // It stays while the next try runs, so the focus has a place.
        <button
          type="button"
          className="btn"
          ref={button}
          aria-disabled={loading}
          onClick={() => {
            if (loading) return;
            setAsked(true);
            onRetry();
          }}
          data-testid="board-retry"
        >
          {t.retry}
        </button>
      )}
    </div>
  );
}

export interface LeaderboardProps {
  cloud: Cloud;
  go: Go;
  levels: readonly LevelInfo[];
  levelId?: string | undefined;
  save: SaveData;
  /** Play today's shortest. */
  onGolf: () => void;
}

/** The levels each player finished: the top, the players around you, and who is next to catch up with. */
function ProgressTable({ data, me, save, levels, titleOf }: { data: ProgressBoard; me: string | null; save: SaveData; levels: readonly LevelInfo[]; titleOf: (id: string | null) => string }) {
  const [all, setAll] = useState(false);
  const mine = finishedLevels(save, levels);
  const s = standing(data, me, mine.length, mine.at(-1) ?? null);
  const list: readonly (StandRow | 'gap')[] = all ? s.rows : s.short;
  return (
    <div>
      {mine.length === 0 ? (
        <p data-testid="board-next">{t.startHere}</p>
      ) : (
        <p data-testid="board-next">{s.next ? t.next(s.next.levels, s.next.username) : t.inFront}</p>
      )}
      {list.length > 0 && (
        <table className="board-table" data-testid="board-progress">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">{t.player}</th>
              <th scope="col">{t.done}</th>
              <th scope="col" className="board-far">{t.furthestLevel}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r, i) =>
              r === 'gap' ? (
                <tr key={`gap-${i}`} className="board-gap" aria-hidden="true">
                  <td colSpan={4}>⋯</td>
                </tr>
              ) : (
                <tr key={r.me ? '*me' : r.username} aria-current={r.me ? 'true' : undefined}>
                  <td>{r.rank ?? '–'}</td>
                  <td>{r.me ? (me ? `${me} (${t.you})` : t.guest) : r.username}</td>
                  <td>
                    {r.done}/{levels.length}
                  </td>
                  <td className="board-far">{titleOf(r.furthest)}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}
      {s.short.includes('gap') && (
        <div className="actions">
          <button type="button" className="btn" onClick={() => setAll(!all)} aria-expanded={all} data-testid="board-all">
            {all ? t.showLess : t.showAll}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Today's shortest and where everyone is on the path. Each level's fewest keys
 * is next to the level itself (LevelBoardPanel); an old /leaderboard/<level>
 * address still shows that level here. Public: every account is listed.
 */
export function LeaderboardScreen({ cloud, go, levels, levelId, save, onGolf }: LeaderboardProps) {
  const token = cloud.account?.token;
  const me = cloud.account?.username ?? null;
  const level = levels.find((l) => l.id === levelId);
  const [tries, setTries] = useState(0);
  const retry = useCallback(() => setTries((n) => n + 1), []);
  const progress = useLoad<ProgressBoard>(cloud.enabled ? () => cloud.api.progressBoard(token) : null, [cloud.enabled, token, tries]);
  const board = useLoad<LevelBoard>(cloud.enabled && level ? () => cloud.api.levelBoard(level.id, token) : null, [cloud.enabled, token, level?.id, tries]);
  const golf = golfForDate(utcDate(new Date()));
  const golfBoard = useLoad<LevelBoard>(cloud.enabled ? () => cloud.api.levelBoard(golf.id, token) : null, [cloud.enabled, token, golf.id, tries]);
  const titleOf = (id: string | null) => {
    const i = levels.findIndex((l) => l.id === id);
    return i < 0 ? '' : `${i + 1}. ${loc(levels[i]!.title)}`;
  };

  const others =
    progress?.state === 'ok'
      ? progress.data.rows.flatMap((r) => {
          const l = levels.find((x) => x.id === r.furthest);
          return l ? [{ username: r.username, chapter: l.chapter }] : [];
        })
      : [];

  const golfOpen = isPast(levels, GOLF_AFTER, save);
  const golfSection = (
    <section className="block" aria-labelledby="board-golf-h" data-testid="board-golf-section">
      <h2 id="board-golf-h" className="block-title">
        {t.golf}
      </h2>
      <p className="dim small">{t.golfNote(golf.best.keys.length)}</p>
      {golfBoard?.state === 'ok' && <KeysTable data={golfBoard.data} me={me} testid="board-golf" />}
      {golfOpen && (
        <div className="actions">
          <button type="button" className="btn" onClick={onGolf} data-testid="board-golf-play">
            {say("Play today's shortest", '玩今天的最短')}
          </button>
        </div>
      )}
    </section>
  );
  const progressSection = (
    <section className="block" aria-labelledby="board-progress-h">
      <h2 id="board-progress-h" className="block-title">
        {t.furthest}
      </h2>
      {progress?.state === 'ok' && <ProgressTable data={progress.data} me={me} save={save} levels={levels} titleOf={titleOf} />}
      {!me && (
        <p>
          <PageLink to={ACCOUNT_SCREEN} go={go} current={false} testId="board-join" className="text-link">
            {t.signInToJoin}
          </PageLink>
        </p>
      )}
    </section>
  );

  return (
    <main className="board" data-testid="leaderboard">
      <h1 className="visually-hidden" tabIndex={-1}>{t.heading}</h1>
      {!cloud.enabled ? (
        <p className="dim">{strings.profile.noServer}</p>
      ) : (
        <>
          <Status loads={[golfBoard, progress, board]} onRetry={retry} />

          <div className="board-columns">
            {/* Your own place first: it is there for everyone, on every day. */}
            <div>
              {progressSection}
              {golfSection}
            </div>
            <RouteMap levels={levels} save={save} others={others} me={me} />
          </div>

          {level && (
            <section className="block" aria-labelledby="board-level-h">
              <h2 id="board-level-h" className="block-title">
                {t.fewestKeys}: {titleOf(level.id)}
              </h2>
              {board?.state === 'ok' && <KeysTable data={board.data} me={me} testid="board-keys" />}
            </section>
          )}

        </>
      )}
    </main>
  );
}
