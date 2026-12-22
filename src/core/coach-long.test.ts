import { expect, it, vi } from 'vitest';
import { coach } from './coach';
import { simulate } from './motions';
import { coachCommands } from './progress';
import { LEVELS } from '../levels';
import * as solver from './solver';

vi.mock('./solver', { spy: true });

// Every run of steps asked the solver twice: a very long play held up the result page for seconds.
it('a very long play asks the solver only about its longest runs', () => {
  const level = LEVELS.find((l) => l.id === 'hash')!;
  const wander = [...'jjjjjj', ...'lllll', ...'wwwww', ...'kkkkkkkk', ...'hhhh'];
  const keys = Array.from({ length: 40 }, () => wander).flat();
  const path = (k: readonly string[]) => ({ keys: k, frames: simulate(level.text, level.start, k) });
  const r = coach({
    level,
    learned: coachCommands(LEVELS, LEVELS.indexOf(level)),
    player: path(keys),
    better: path(level.recommended.keys),
    bestLength: level.best.keys.length,
    bestProven: level.best.proven,
  });
  expect(r.tip.kind).not.toBe('beat');
  expect(vi.mocked(solver.solveShortest).mock.calls.length).toBeLessThanOrEqual(10);
});
