import type { Level } from '../core/types';
import type { SaveData } from '../core/storage';
import { RouteMap } from './MapScreen';
import type { LevelBoard, ProgressBoard } from '../core/cloud';
import { useLoad, type Load } from './useLoad';
import { loc, strings } from '../i18n';
import type { Cloud } from './useCloud';
import { utcDate } from '../core/daily';
import { golfForDate } from '../levels/golf';

const t = strings.board;

/** A fewest-keys table, and the player's own place when they are below it. */
function KeysTable({ data, me, testid }: { data: LevelBoard; me: string | null; testid: string }) {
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
                <td>{i + 1}</td>
                <td>{r.username}</td>
                <td>{r.keys}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data.me && !data.rows.some((r) => r.username === me) && <p data-testid={`${testid}-me`}>{t.myPlace(data.me.rank, data.me.keys)}</p>}
    </>
  );
}

function Status({ v }: { v: Load<unknown> }) {
  if (v.state === 'loading') return <p className="dim" role="status">{t.loading}</p>;
  if (v.state === 'error') return <p className="form-error" role="alert">{v.offline ? t.offline : t.error}</p>;
  return null;
}

export interface LeaderboardProps {
  cloud: Cloud;
  levels: readonly Level[];
  levelId?: string | undefined;
  save: SaveData;
}

/**
 * Today's shortest and where everyone is on the path. Each level's fewest keys
 * is next to the level itself (LevelBoardPanel); an old /leaderboard/<level>
 * address still shows that level here. Public: every account is listed.
 */
export function LeaderboardScreen({ cloud, levels, levelId, save }: LeaderboardProps) {
  const token = cloud.account?.token;
  const me = cloud.account?.username ?? null;
  const level = levels.find((l) => l.id === levelId);
  const progress = useLoad<ProgressBoard>(cloud.enabled ? () => cloud.api.progressBoard(token) : null, [cloud.enabled, token]);
  const board = useLoad<LevelBoard>(cloud.enabled && level ? () => cloud.api.levelBoard(level.id, token) : null, [cloud.enabled, token, level?.id]);
  const golf = golfForDate(utcDate(new Date()));
  const golfBoard = useLoad<LevelBoard>(cloud.enabled ? () => cloud.api.levelBoard(golf.id, token) : null, [cloud.enabled, token, golf.id]);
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

  return (
    <main className="board" data-testid="leaderboard">
      <h1 className="visually-hidden">{t.heading}</h1>
      {!cloud.enabled ? (
        <p className="dim">{strings.profile.noServer}</p>
      ) : (
        <>
          {!me && <p className="dim small">{t.signInToJoin}</p>}

          <section className="block" aria-labelledby="board-golf-h" data-testid="board-golf-section">
            <h2 id="board-golf-h" className="block-title">
              {t.golf}
            </h2>
            <p className="dim small">{t.golfNote(golf.best.keys.length)}</p>
            {golfBoard && <Status v={golfBoard} />}
            {golfBoard?.state === 'ok' && <KeysTable data={golfBoard.data} me={me} testid="board-golf" />}
          </section>

          <section className="block" aria-labelledby="board-progress-h">
            <h2 id="board-progress-h" className="block-title">
              {t.furthest}
            </h2>
            {progress && <Status v={progress} />}
            <div className="board-progress">
              <RouteMap levels={levels} save={save} others={others} me={me} />
            {progress?.state === 'ok' &&
              (progress.data.rows.length === 0 ? (
                <p className="dim">{t.empty}</p>
              ) : (
                <table className="board-table" data-testid="board-progress">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">{t.player}</th>
                      <th scope="col">{t.done}</th>
                      <th scope="col">{t.furthestLevel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {progress.data.rows.map((r, i) => (
                      <tr key={r.username} aria-current={r.username === me ? 'true' : undefined}>
                        <td>{i + 1}</td>
                        <td>{r.username}</td>
                        <td>
                          {r.done}/{progress.data.total}
                        </td>
                        <td>{titleOf(r.furthest)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          </section>

          {level && (
            <section className="block" aria-labelledby="board-level-h">
              <h2 id="board-level-h" className="block-title">
                {t.fewestKeys}: {titleOf(level.id)}
              </h2>
              {board && <Status v={board} />}
              {board?.state === 'ok' && <KeysTable data={board.data} me={me} testid="board-keys" />}
            </section>
          )}

        </>
      )}
    </main>
  );
}
