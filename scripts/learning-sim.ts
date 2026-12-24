/**
 * Simulated learners who forget, over a month of endless practice (stage 99). Model: src/core/learnerSim.ts.
 *
 * npx vite-node scripts/learning-sim.ts policies [players]  the game's way of choosing moves against alternatives (paired, ±2 SE)
 * npx vite-node scripts/learning-sim.ts spread [players]    the same rounds in a month, spread over more or fewer days
 * npx vite-node scripts/learning-sim.ts chart [players]     whether the speed chart moves with the player's real speed
 *
 * 200 players per rule take about 3.5 minutes.
 */
import { LEARNERS, POLICIES, learnMonth } from '../src/core/learnerSim';

const what = process.argv[2] ?? 'policies';
const N = Number(process.argv[3] ?? 100);
const DAYS = 28;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const se2 = (xs: number[]) => {
  const m = avg(xs);
  return 2 * Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1) / xs.length);
};
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const players = (l: (typeof LEARNERS)[number], p = POLICIES[0]!) => Array.from({ length: N }, (_, s) => learnMonth(l, p, DAYS, s + 1));

if (what === 'policies') {
  console.log(`Each rule against the game's, same ${N} players: change in accuracy a week after the month (all of the first 10 moves, and the weakest 5).`);
  for (const l of LEARNERS) {
    const base = players(l);
    console.log(`\n## ${l.name}: now ${pct(avg(base.map((r) => r.afterBreak.accuracy)))}, weakest ${pct(avg(base.map((r) => r.afterBreak.weakest)))}, ${avg(base.map((r) => r.afterBreak.kpm)).toFixed(0)} keys/min, ${avg(base.map((r) => r.open)).toFixed(1)} moves open`);
    for (const p of POLICIES.slice(1)) {
      const runs = players(l, p);
      const d = runs.map((r, i) => (r.afterBreak.accuracy - base[i]!.afterBreak.accuracy) * 100);
      const w = runs.map((r, i) => (r.afterBreak.weakest - base[i]!.afterBreak.weakest) * 100);
      console.log(`  ${p.name.padEnd(30)} ${avg(d).toFixed(2).padStart(6)} ±${se2(d).toFixed(2)}   weakest ${avg(w).toFixed(2).padStart(6)} ±${se2(w).toFixed(2)}`);
    }
  }
} else if (what === 'spread') {
  console.log(`The same 140 rounds in 4 weeks, ${N} players each, with normal and weak memory.`);
  const base = LEARNERS[0]!;
  for (const memory of [1, 0.5])
    for (const [name, days, rounds] of [
      ['7 days x 20', [0, 1, 2, 3, 4, 5, 6], 20],
      ['5 days x 28', [0, 1, 2, 3, 4], 28],
      ['2 days x 70', [0, 3], 70],
      ['1 day x 140', [0], 140],
    ] as const) {
      const runs = players({ ...base, memory, days, rounds });
      console.log(
        `memory ${memory} ${name.padEnd(12)} end ${pct(avg(runs.map((r) => r.weeks.at(-1)!.accuracy)))} · a week later ${pct(avg(runs.map((r) => r.afterBreak.accuracy)))}, weakest ${pct(avg(runs.map((r) => r.afterBreak.weakest)))} · ${avg(runs.map((r) => r.afterBreak.kpm)).toFixed(0)} keys/min · ${avg(runs.map((r) => r.open)).toFixed(1)} open`,
      );
    }
} else if (what === 'chart') {
  console.log(`What the speed chart shows each week (average of played days), against the real speed and accuracy at the end of that week; and how often the two move the same way from one week to the next. ${N} players each.`);
  for (const l of LEARNERS) {
    let agree = 0;
    let total = 0;
    const chart: number[][] = [[], [], [], []];
    const real: number[][] = [[], [], [], []];
    const acc: number[][] = [[], [], [], []];
    for (const r of players(l)) {
      const byWeek = [0, 1, 2, 3].map((w) => avg(r.chart.filter((c) => Math.floor(c.day / 7) === w).map((c) => c.kpm)));
      byWeek.forEach((v, w) => {
        chart[w]!.push(v);
        real[w]!.push(r.weeks[w]!.kpm);
        acc[w]!.push(r.weeks[w]!.accuracy);
      });
      for (let w = 1; w < 4; w++) {
        total++;
        if (Math.sign(byWeek[w]! - byWeek[w - 1]!) === Math.sign(r.weeks[w]!.kpm - r.weeks[w - 1]!.kpm)) agree++;
      }
    }
    const row = (xs: number[][], f: (x: number) => string) => xs.map((x) => f(avg(x))).join(' → ');
    console.log(`${l.name.padEnd(30)} chart ${row(chart, (x) => x.toFixed(0))} | real ${row(real, (x) => x.toFixed(0))} | accuracy ${row(acc, (x) => (x * 100).toFixed(0))} | same way ${Math.round((agree / total) * 100)}%`);
  }
} else {
  console.log('policies, spread or chart');
}
