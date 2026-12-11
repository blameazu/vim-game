import { useMemo } from 'react';
import type { Level } from '../core/types';
import type { SaveData } from '../core/storage';
import type { LevelBoard } from '../core/cloud';
import { placeOnBoard } from '../core/levelBoard';
import { strings } from '../i18n';
import type { Cloud } from './useCloud';
import { useLoad } from './useLoad';

const t = strings.board;

/**
 * The fewest keys for one level, next to the level itself: the first rows and
 * the player's place, their local best included. Nothing without a server;
 * nothing while loading or offline, so it never gets in the way of playing.
 */
export function LevelBoardPanel({ cloud, level, save, size, testId }: { cloud: Cloud; level: Level; save: SaveData; size: number; testId: string }) {
  const token = cloud.account?.token;
  const me = cloud.account?.username ?? null;
  const board = useLoad<LevelBoard>(cloud.enabled ? () => cloud.api.levelBoard(level.id, token) : null, [cloud.enabled, token, level.id]);
  const best = save.best[level.id];
  const localKeys = best && best.levelVersion === level.version ? best.keys : null;
  const placed = useMemo(() => (board?.state === 'ok' ? placeOnBoard(board.data, me, localKeys, size) : null), [board, me, localKeys, size]);
  if (!placed) return null;
  const mineShown = placed.top.some((r) => r.me);
  return (
    <section className="panel level-board" aria-labelledby={`${testId}-h`} data-testid={testId}>
      <h2 id={`${testId}-h`} className="panel-title">
        {t.levelHeading}
      </h2>
      {placed.top.length === 0 ? (
        <p className="dim small">{t.beFirst}</p>
      ) : (
        <ol className="level-board-rows">
          {placed.top.map((r) => (
            <li key={r.username} aria-current={r.me ? 'true' : undefined} className={r.rank === 1 ? 'board-first' : undefined}>
              <span className="board-rank">{r.rank}</span>
              <span className="board-name">{r.me ? `${r.username} (${t.you})` : r.username}</span>
              <span className="board-keys">{t.keysShort(r.keys)}</span>
            </li>
          ))}
        </ol>
      )}
      {placed.mine && !mineShown && (
        <p className="small" data-testid={`${testId}-me`}>
          {placed.mine.rank === null ? t.myKeys(placed.mine.keys) : t.myPlace(placed.mine.rank, placed.mine.keys)}
        </p>
      )}
      {!me && <p className="dim small">{t.signInToJoin}</p>}
    </section>
  );
}
