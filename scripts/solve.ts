// Prints the solver result for every move level. Usage: npx vite-node scripts/solve.ts [id]
import { ALL_LEVELS } from '../src/levels';
import { solveLevel } from '../src/core/solver';
import { simulate } from '../src/core/motions';
import { goalProgress } from '../src/core/goals';

const only = process.argv[2];
for (const l of ALL_LEVELS) {
  if (l.kind !== 'move' || (only && l.id !== only && !l.id.startsWith(only))) continue;
  const t0 = Date.now();
  const s = solveLevel(l);
  const frames = simulate(l.text, l.start, l.recommended.keys);
  const done = goalProgress(l, frames).at(-1);
  console.log(
    l.id.padEnd(16),
    'rec', l.recommended.keys.join('').padEnd(22), l.recommended.keys.length, done === l.goals.length ? 'ok' : `FAIL(${done})`,
    '| best', s ? `${s.keys.join('')} ${s.length} ${s.proven ? 'proven' : 'known'}` : 'none',
    `${Date.now() - t0}ms`,
  );
}
