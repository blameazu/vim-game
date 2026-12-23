/**
 * Simulated players in endless practice over weeks (stage 58).
 * npx vite-node scripts/endless-sim.ts [days] [profile name part] [edit]
 */
import { PROFILES, simulate } from '../src/core/endlessSim';

const days = Number(process.argv[2] ?? 21);
const only = process.argv[3];
const track = process.argv[4] === 'edit' ? 'edit' : 'move';
for (const p of PROFILES.filter((x) => !only || x.name.includes(only))) {
  const t0 = Date.now();
  const r = simulate(p, days, 7, '2026-12-01', track);
  console.log(`\n## ${p.name}, ${track} rounds (${days} days, ${Math.round((Date.now() - t0) / 1000)} s)`);
  console.log('day  rounds open  kpm  goal beaten swings level');
  for (const [i, d] of r.days.entries()) console.log(`${String(i + 1).padStart(3)} ${String(d.rounds).padStart(6)} ${String(d.open).padStart(4)} ${String(d.kpm).padStart(4)} ${String(d.goal ?? '-').padStart(5)} ${d.beaten ? '  yes' : '   no'} ${String(d.swings).padStart(6)} ${d.level.toFixed(1).padStart(5)}`);
  const withGoal = r.days.filter((d) => d.goal !== null);
  const total = r.days.reduce((a, d) => a + d.rounds, 0);
  console.log(`goal beaten on ${withGoal.filter((d) => d.beaten).length} of ${withGoal.length} days · length changes per 25 rounds: ${((r.days.reduce((a, d) => a + d.swings, 0) * 25) / total).toFixed(1)} · open: ${track === 'edit' ? r.data.editOpen : r.data.open}`);
  console.log('opened on day:', Object.entries(r.openedOn).map(([c, n]) => `${c}:${n}`).join(' '));
  const advice: Record<string, number> = {};
  for (const a of r.advice) advice[a ?? 'none'] = (advice[a ?? 'none'] ?? 0) + 1;
  console.log('advice at the end of each set (stage 70):', Object.entries(advice).map(([k, n]) => `${k} ${n}`).join(', '));
  console.log('asked / mastery:', Object.entries(r.mastery).map(([c, m]) => `${c} ${r.asked[c] ?? 0}/${Math.round(m * 100)}%`).join('  '));
}
