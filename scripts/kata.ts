// Times kata generation and prints a few. Usage: npx vite-node scripts/kata.ts [rounds per set]
import { makeKata, KATA_SETS } from '../src/levels/kata';

const n = Number(process.argv[2] ?? 40);
for (const s of KATA_SETS) {
  let max = 0;
  let total = 0;
  for (let seed = 1; seed <= n; seed++) {
    const t0 = performance.now();
    const k = makeKata(s.id, seed);
    const dt = performance.now() - t0;
    max = Math.max(max, dt);
    total += dt;
    if (seed <= 2) console.log(s.id, seed, k.level.recommended.keys.join(''), k.level.best.proven ? 'proven' : 'NOT proven');
  }
  console.log(s.id, 'avg', (total / n).toFixed(1), 'ms, max', max.toFixed(1), 'ms');
}
