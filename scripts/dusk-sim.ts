/**
 * Plays runs before dark (stage 154) with made-up players, to see how far they get and how long a run takes.
 * `npx vite-node scripts/dusk-sim.ts [runs] [player]`. The players are guesses; what counts is that every one of them gets
 * past the first camp, that a run ends within a few minutes, and that being better shows in the steps.
 */
import { addRound, emptyEndless, type EndlessData, type Round } from '../src/core/endless';
import { ROAD_STEPS, START_LIGHT, brighter, knownOf, lightOf, roadsFrom, shortcut, type Road } from '../src/core/dusk';
import { LEVELS } from '../src/levels';
import { rng } from '../src/levels/kata';
import { nextTarget } from '../src/ui/dusk/round';

const RUNS = Number(process.argv[2] ?? 20);
// think: before the first key. key: each. find: chance to see the shortest way at once.
const PLAYERS = [
  { name: 'first day', levels: 20, think: 3500, key: 600, find: 0.35 },
  { name: 'beginner', levels: 40, think: 2200, key: 420, find: 0.5 },
  { name: 'halfway', levels: 90, think: 1500, key: 300, find: 0.65 },
  { name: 'whole path', levels: 161, think: 1100, key: 230, find: 0.8 },
  { name: 'daily Vim', levels: 161, think: 650, key: 150, find: 0.9 },
];
for (const p of PLAYERS.filter((x) => !process.argv[3] || x.name === process.argv[3])) {
  const random = rng(7);
  const learned = new Set(LEVELS.slice(0, p.levels).flatMap((l) => l.allowed));
  let data: EndlessData = emptyEndless();
  const steps: number[] = [];
  const secs: number[] = [];
  let slowest = 0;
  for (let run = 0; run < RUNS; run++) {
    let light = START_LIGHT;
    let n = 0;
    let time = 0;
    let last: string | null = null;
    const seen = new Set<readonly string[]>();
    for (let road = 0; light > 0 && road < 60; road++) {
      const known = knownOf(data, learned);
      const way: Road = roadsFrom(data, known, last, road, random)[0]!;
      last = way.id;
      light += way.gift;
      let prev: Round | null = null;
      for (let i = 0; i < ROAD_STEPS && light > 0; i++) {
        const t0 = performance.now();
        const r: Round = nextTarget(prev, { data, known, road: way, n: road, today: '2027-01-01', random, seen });
        slowest = Math.max(slowest, performance.now() - t0);
        prev = r;
        const used = r.best.length + (random() < p.find ? 0 : 1 + Math.floor(random() * 4));
        const ms = (p.think + used * p.key) * (0.7 + random() * 0.6);
        light -= ms;
        time += ms;
        if (light <= 0) break;
        n++;
        light = brighter(light, lightOf(road, !!r.target, r.best.length, used));
        data = addRound(data, r, { used, ms }, '2027-01-01', learned).data;
      }
      if (light > 0 && shortcut(light)) {
        road++;
        n += ROAD_STEPS;
      }
    }
    steps.push(n);
    secs.push(time / 1000);
  }
  steps.sort((a, b) => a - b);
  secs.sort((a, b) => a - b);
  const mid = (l: number[]) => Math.round(l[Math.floor(l.length / 2)]!);
  console.log(`${p.name.padEnd(11)} steps ${steps[0]}-${steps.at(-1)}, middle ${mid(steps)}; seconds ${Math.round(secs[0]!)}-${Math.round(secs.at(-1)!)}, middle ${mid(secs)}; slowest target to make ${Math.round(slowest)} ms`);
}
