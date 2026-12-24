import { useMemo } from 'react';
import type { LevelInfo } from '../core/types';
import type { SaveData } from '../core/storage';
import type { LevelBoard } from '../core/cloud';
import { placeOnBoard } from '../core/levelBoard';
import { strings } from '../i18n';
import { ACCOUNT_SCREEN, PageLink, type Go } from './NavBar';
import type { Cloud } from './useCloud';
import { useLoad } from './useLoad';

const t = strings.board;

/** Stands in for a player without an account, to work out their place. No account has an empty name. */
const GUEST = '';

/**
 * The fewest keys for one level, next to the level itself: the first rows and
 * the player's place, their local best included. Nothing without a server;
 * nothing while loading or offline, so it never gets in the way of playing.
 */
export function LevelBoardPanel({ cloud, go, level, save, size, testId }: { cloud: Cloud; go: Go; level: LevelInfo; save: SaveData; size: number; testId: string }) {
  const token = cloud.account?.token;
  const me = cloud.account?.username ?? null;
  const board = useLoad<LevelBoard>(cloud.enabled ? () => cloud.api.levelBoard(level.id, token) : null, [cloud.enabled, token, level.id]);
  const best = save.best[level.id];
  const localKeys = best && best.levelVersion === level.version ? best.keys : null;
  const view = useMemo(() => {
    if (board?.state !== 'ok') return null;
    const placed = placeOnBoard(board.data, me, localKeys, size);
    return { top: placed.top, mine: me === null ? placeOnBoard(board.data, GUEST, localKeys, size).mine : placed.mine };
  }, [board, me, localKeys, size]);
  if (!view) return null;
  const { top, mine } = view;
  const mineShown = top.some((r) => r.me);
  return (
    <section className="panel level-board" aria-labelledby={`${testId}-h`} data-testid={testId}>
      <h2 id={`${testId}-h`} className="panel-title">
        {t.levelHeading}
      </h2>
      {top.length === 0 ? (
        <p className="dim small">{t.beFirst}</p>
      ) : (
        <ol className="level-board-rows">
          {top.map((r) => (
            <li key={r.username} aria-current={r.me ? 'true' : undefined} className={r.rank === 1 ? 'board-first' : undefined}>
              <span className="board-rank">{r.rank}</span>
              <span className="board-name">{r.me ? `${r.username} (${t.you})` : r.username}</span>
              <span className="board-keys">{t.keysShort(r.keys)}</span>
            </li>
          ))}
        </ol>
      )}
      {mine && !mineShown && top.length > 0 && (
        <p className="small" data-testid={`${testId}-me`}>
          {mine.rank === null ? t.myKeys(mine.keys) : mine.rank === 1 ? t.shareFirst(mine.keys) : t.myPlace(mine.rank, mine.keys)}
        </p>
      )}
      {me === null && (
        <p className="small">
          <PageLink to={ACCOUNT_SCREEN} go={go} current={false} testId={`${testId}-join`} className="text-link">
            {t.signInToJoin}
          </PageLink>
        </p>
      )}
    </section>
  );
}
