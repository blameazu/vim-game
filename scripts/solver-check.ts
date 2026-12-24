/**
 * Times the shortest-path solver and writes every answer it gives, so a faster solver
 * can be checked to give the very same answers (stage 72).
 * npx vite-node scripts/solver-check.ts [out.json] [rounds per move] [extra moves, e.g. "*,#"]
 * Compare two runs: npx vite-node scripts/solver-check.ts --diff old.json new.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { ALL_LEVELS, TASKS } from '../src/levels';
import { solveLevel, solveShortest } from '../src/core/solver';
import { LADDER, EDIT_LADDER, makeRound, type EditSkill } from '../src/core/endless';
import { makeEditRound } from '../src/core/endlessEdit';
import { KATA_TEXTS, rng } from '../src/levels/kata';
import { LONG_TEXTS, MORE_TEXTS } from '../src/levels/endlessTexts';
import type { Pos } from '../src/core/types';

if (process.argv[2] === '--diff') {
  const a = JSON.parse(readFileSync(process.argv[3]!, 'utf8')) as { answers: Record<string, string> };
  const b = JSON.parse(readFileSync(process.argv[4]!, 'utf8')) as { answers: Record<string, string> };
  const keys = new Set([...Object.keys(a.answers), ...Object.keys(b.answers)]);
  let diff = 0;
  for (const k of keys) {
    if (a.answers[k] !== b.answers[k]) {
      if (diff++ < 20) console.log(`${k}\n  old: ${a.answers[k]}\n  new: ${b.answers[k]}`);
    }
  }
  console.log(`${keys.size} answers, ${diff} different`);
  process.exit(diff ? 1 : 0);
}

const out = process.argv[2] ?? 'solver-check.json';
const n = Number(process.argv[3] ?? 20);
const extra = (process.argv[4] ?? '').split(',').filter(Boolean);
const answers: Record<string, string> = {};
const times: Record<string, number> = {};
const time = <T,>(group: string, f: () => T): T => {
  const t0 = performance.now();
  const r = f();
  times[group] = (times[group] ?? 0) + performance.now() - t0;
  return r;
};
const TEXTS = [...KATA_TEXTS, ...MORE_TEXTS];
const MOVES = [...new Set([...LADDER.filter((c) => c !== 'count'), ...extra])];

// 1. Every move level, daily level and task the solver can solve.
for (const level of ALL_LEVELS) {
  if (level.kind !== 'move') continue;
  const s = time('levels', () => solveLevel(level));
  answers[`level ${level.id}`] = s ? `${s.keys.join(' ')} ${s.proven}` : 'none';
}
void TASKS;

// 2. Raw searches: every place the search settles, in order, with its cost and path, from random starts.
// The strongest check: the order and the paths decide which rounds endless practice builds.
{
  const random = rng(72);
  for (let i = 0; i < n * 6; i++) {
    const texts = i % 5 === 0 ? LONG_TEXTS : TEXTS;
    const text = texts[Math.floor(random() * texts.length)]!;
    const line = Math.floor(random() * text.length);
    const start: Pos = { line, ch: Math.floor(random() * Math.max(1, text[line]!.length)) };
    const open = Math.max(6, Math.floor(random() * (MOVES.length + 1)));
    const allowed = [...MOVES.slice(0, open), ...(random() < 0.5 ? ['count'] : [])];
    const h = createHash('sha1');
    let settled = 0;
    time('searches', () =>
      solveShortest(text, start, [], allowed, {
        maxStates: 80_000,
        maxCost: 8,
        visit: (p, cost, path) => {
          settled++;
          h.update(`${p.line},${p.ch},${cost},${path().join('')};`);
          return 'go';
        },
      }),
    );
    answers[`search ${i}`] = `${settled} ${h.digest('hex')}`;
  }
}

// 3. Endless rounds: n for every move (all moves open, with counts), from a seeded random.
for (const focus of MOVES) {
  const random = rng(1000 + MOVES.indexOf(focus));
  const allowed = [...new Set([...MOVES, 'count'])];
  for (let i = 0; i < n; i++) {
    const long = focus === '<C-d>' || focus === '<C-u>';
    const texts = long ? LONG_TEXTS : TEXTS;
    const text = texts[Math.floor(random() * texts.length)]!;
    const r = time(`round ${focus}`, () => makeRound(text, { line: 0, ch: 0 }, allowed, focus, random, 5, [3, 5]));
    answers[`round ${focus} ${i}`] = r ? `${r.start.line},${r.start.ch}>${r.goal.line},${r.goal.ch} ${r.best.join(' ')}` : 'none';
  }
}

// 4. Edit rounds (their suggested path comes from solveToFinish).
for (const focus of EDIT_LADDER) {
  const random = rng(2000 + EDIT_LADDER.indexOf(focus));
  for (let i = 0; i < n; i++) {
    const r = time(`edit ${focus}`, () => makeEditRound(TEXTS, focus as EditSkill, [...EDIT_LADDER], MOVES, random));
    answers[`edit ${focus} ${i}`] = r ? `${r.start.line},${r.start.ch}>${r.at.line},${r.at.ch} ${r.best.join(' ')}` : 'none';
  }
}

const total = Object.values(times).reduce((a, b) => a + b, 0);
writeFileSync(out, JSON.stringify({ times, answers }, null, 1));
const top = Object.entries(times).sort((a, b) => b[1] - a[1]).slice(0, 12);
console.log(`${Object.keys(answers).length} answers, ${Math.round(total)} ms in all`);
for (const [g, ms] of top) console.log(`${g.padEnd(16)} ${Math.round(ms)} ms`);
