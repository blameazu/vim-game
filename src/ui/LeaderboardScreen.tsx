import { useEffect, useState } from 'react';
import type { Level } from '../core/types';
import { ApiError, type LevelBoard, type ProgressBoard } from '../core/cloud';
import { loc, strings } from '../i18n';
import type { Cloud } from './useCloud';

const t = strings.board;

type Load<T> = { state: 'loading' } | { state: 'ok'; data: T } | { state: 'error'; offline: boolean };

function useLoad<T>(load: (() => Promise<T>) | null, deps: unknown[]): Load<T> | null {
  const [v, setV] = useState<Load<T> | null>(null);
  useEffect(() => {
    if (!load) {
      setV(null);
      return;
    }
    let live = true;
    setV({ state: 'loading' });
    load().then(
      (data) => live && setV({ state: 'ok', data }),
      (e) => live && setV({ state: 'error', offline: e instanceof ApiError && e.code === 'offline' }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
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
  onLevel: (id: string) => void;
  onBack: () => void;
}

/** Who got furthest, and the fewest keys for one level. Public: every account is listed. */
export function LeaderboardScreen({ cloud, levels, levelId, onLevel, onBack }: LeaderboardProps) {
  const token = cloud.account?.token;
  const me = cloud.account?.username ?? null;
  const level = levels.find((l) => l.id === levelId);
  const progress = useLoad<ProgressBoard>(cloud.enabled ? () => cloud.api.progressBoard(token) : null, [cloud.enabled, token]);
  const board = useLoad<LevelBoard>(cloud.enabled && level ? () => cloud.api.levelBoard(level.id, token) : null, [cloud.enabled, token, level?.id]);
  const titleOf = (id: string | null) => {
    const i = levels.findIndex((l) => l.id === id);
    return i < 0 ? '' : `${i + 1}. ${loc(levels[i]!.title)}`;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target instanceof HTMLSelectElement)) onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <main className="board" data-testid="leaderboard">
      <header className="game-header">
        <button type="button" className="btn btn-quiet" onClick={onBack}>
          ← {strings.game.levels}
        </button>
        <h1 className="game-title">{t.heading}</h1>
      </header>
      {!cloud.enabled ? (
        <p className="dim">{strings.profile.noServer}</p>
      ) : (
        <>
          <p className="dim small">{me ? t.public : t.signInToJoin}</p>

          <section className="panel" aria-labelledby="board-level-h">
            <h2 id="board-level-h" className="panel-title">
              {t.fewestKeys}
            </h2>
            <label className="board-pick">
              {t.pickLevel}{' '}
              <select value={level?.id ?? ''} onChange={(e) => e.target.value && onLevel(e.target.value)} data-testid="board-level">
                <option value="">{t.choose}</option>
                {levels.map((l, i) => (
                  <option key={l.id} value={l.id}>
                    {i + 1}. {loc(l.title)}
                  </option>
                ))}
              </select>
            </label>
            {board && <Status v={board} />}
            {board?.state === 'ok' &&
              (board.data.rows.length === 0 ? (
                <p className="dim">{t.empty}</p>
              ) : (
                <table className="board-table" data-testid="board-keys">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">{t.player}</th>
                      <th scope="col">{t.keys}</th>
                      <th scope="col">{t.check}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {board.data.rows.map((r, i) => (
                      <tr key={r.username} aria-current={r.username === me ? 'true' : undefined}>
                        <td>{i + 1}</td>
                        <td>{r.username}</td>
                        <td>{r.keys}</td>
                        <td className={r.verified ? 'board-ok' : 'dim'}>{r.verified ? `✓ ${t.verified}` : t.unverified}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            {board?.state === 'ok' && board.data.me && !board.data.rows.some((r) => r.username === me) && (
              <p data-testid="board-me">{t.myPlace(board.data.me.rank, board.data.me.keys)}</p>
            )}
            {level?.kind === 'edit' && <p className="dim small">{t.editNote}</p>}
          </section>

          <section className="panel" aria-labelledby="board-progress-h">
            <h2 id="board-progress-h" className="panel-title">
              {t.furthest}
            </h2>
            {progress && <Status v={progress} />}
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
          </section>
        </>
      )}
    </main>
  );
}
