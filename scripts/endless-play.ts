// Play endless practice as a whole without the screen, as one of three people (stage 144): what each set end says,
// how often choice and two-place rounds come. Usage: npx vite-node scripts/endless-play.ts beginner|vim|day30   (V=1 prints every round; SEED=n)
// @ts-nocheck
import { LEVELS } from '../src/levels';
import { learnedSoFar } from '../src/core/progress';
import { emptySave, addRecord } from '../src/core/storage';
import { emptyEndless, emptySession, startDifficulty, masteryOf, speedsOf, SET_ROUNDS, openCommands, openEdits } from '../src/core/endless';
import { nextRound } from '../src/ui/endless/nextRound';
import { endRound } from '../src/ui/endless/roundEnd';
import { rng } from '../src/levels/kata';
import { addDays } from '../src/core/daily';

(globalThis as any).performance ??= { now: () => 0 };
const who = process.argv[2] ?? 'beginner';
const verbose = !!process.env.V;
const random = rng(Number(process.env.SEED ?? 1));

function saveTo(chapter: number) {
  let s = emptySave();
  for (const l of LEVELS.filter((l) => l.chapter <= chapter)) {
    const keys = l.recommended.keys;
    s = addRecord(s, { levelId: l.id, levelVersion: l.version, startedAt: '2027-01-01T08:00:00.000Z', keys: keys.map((key, t) => ({ key, t })), totalKeys: keys.length, stars: 3, completed: true, hintsUsed: 0 });
  }
  return s;
}

const P = {
  beginner: { learned: learnedSoFar(LEVELS, saveTo(4)), ms: 900, faster: 0.99, err: 0.3, days: 3, sets: { move: 2, edit: 0 }, report: [1, 2, 3] },
  vim: { learned: new Set<string>(), ms: 260, faster: 1, err: 0.03, days: 3, sets: { move: 3, edit: 3 }, report: [1, 2, 3] },
  day30: { learned: learnedSoFar(LEVELS, saveTo(40)), ms: 800, faster: 0.98, err: 0.15, days: 30, sets: { move: 1, edit: 1 }, report: [1, 10, 29, 30] },
}[who]!;

let data = emptyEndless();
const lines: string[] = [];
const stats = { rounds: 0, sameFocus: 0, sameText: 0, choice: 0, two: 0, retryChain: 0, setEnds: [] as any[] };
for (let day = 1; day <= P.days; day++) {
  const today = addDays('2027-01-10', day);
  const ms = P.ms * Math.pow(P.faster, day - 1);
  for (const track of ['move', 'edit'] as const) {
    let session = emptySession();
    let difficulty = startDifficulty();
    let prev = null;
    let retry = null;
    let retried = null;
    let tipsGiven = [];
    for (let set = 0; set < P.sets[track]; set++) {
      const start = { stats: session, mastery: masteryOf(data, track), speeds: speedsOf(data, track) };
      let timings = [];
      let lastText = '';
      let lastFocus = '';
      for (let i = 0; i < SET_ROUNDS; i++) {
        prev = nextRound(prev, { data, random, today, track, daily: null, drill: null, pinned: null, practice: null, difficulty: difficulty.level, retry, learned: P.learned });
        const r = prev.round;
        const wrong = random() < P.err;
        const keys = [...(wrong ? ['l', 'h', 'l'] : []), ...r.best];
        const per = ms * (0.7 + 0.6 * random());
        const times = keys.map((_, k) => 600 + per * (k + 1));
        const after = endRound({ round: r, keys, times, used: keys.length, ms: times.at(-1)! }, { data, today, mode: 'endless', session, difficulty, daily: null, drill: null, pinned: null, practice: null, retried, set: start, timings, learned: P.learned, tipsGiven });
        stats.rounds++;
        if (r.focus === lastFocus) stats.sameFocus++;
        if (r.text.join('\n') === lastText) stats.sameText++;
        if (r.choice) stats.choice++;
        if (r.uses.length === 2) stats.two++;
        if (retried && after.retry) stats.retryChain++;
        lastText = r.text.join('\n');
        lastFocus = r.focus;
        data = after.data;
        session = after.session;
        difficulty = after.difficulty;
        timings = after.timings;
        retry = after.retry;
        retried = after.retry;
        const extra = [after.opened && `opened ${after.opened}`, after.paceBeat !== null && `paceBeat ${after.paceBeat}`].filter(Boolean);
        if (verbose && P.report.includes(day)) lines.push(`d${day} ${track} ${i + 1} ${r.choice ? 'CHOICE' : r.focus} uses=${r.uses.join(',')} best=${r.best.length} used=${keys.length} ${extra.join(' ')}${after.retry ? ' retry=' + after.retry : ''}`);
        if (after.setEnd) {
          if (after.setEnd.advice && after.setEnd.advice.kind !== 'weakest') tipsGiven = [...tipsGiven, after.setEnd.advice.kind];
          const e = after.setEnd;
          const shown = [`kpm ${e.kpm}`, e.record ? (e.best > 0 ? 'RECORD' : 'FIRST') : `best ${e.best}`, !e.record && e.usual ? `usual ${e.usual}` : '', e.improved ? `improved ${e.improved.command}` : '', e.faster ? `faster ${e.faster.command}` : '', e.advice ? `advice ${e.advice.kind}${e.advice.command ? ' ' + e.advice.command : ''}` : '', after.opened ? `+opened ${after.opened}` : '', after.paceBeat !== null ? '+paceBeat' : ''].filter(Boolean);
          stats.setEnds.push({ day, track, n: shown.length, shown });
          if (P.report.includes(day)) lines.push(`SET END d${day} ${track}: ${shown.join(' | ')}  (open m${openCommands(data).length} e${openEdits(data).length})`);
        }
      }
    }
  }
}
console.log(lines.join('\n'));
const n = stats.setEnds.map((s) => s.n);
console.log(JSON.stringify({ who, rounds: stats.rounds, sameFocus: stats.sameFocus, sameText: stats.sameText, choice: stats.choice, two: stats.two, retryChain: stats.retryChain, setEnds: n.length, linesPerSetEnd: { min: Math.min(...n), max: Math.max(...n), avg: +(n.reduce((a, b) => a + b, 0) / n.length).toFixed(1) }, openM: openCommands(data).length, openE: openEdits(data).length }));
import { settled } from '../src/core/endless';
const sm = openCommands(data).filter((c) => settled(data, c)).length, se = openEdits(data).filter((c) => settled(data, c)).length;
console.log('settled moves', sm, '/', openCommands(data).length, 'edits', se, '/', openEdits(data).length);
const adv = stats.setEnds.map((s) => s.shown.find((x) => x.startsWith('advice')) ?? '-');
let rep = 0; for (let i = 1; i < adv.length; i++) if (adv[i] === adv[i - 1] && adv[i] !== '-') rep++;
console.log('advice same as the set before (same track order mixed):', rep, 'of', adv.length);
const byTrack = (t) => stats.setEnds.filter((s) => s.track === t).map((s) => s.shown.find((x) => x.startsWith('advice')) ?? '-');
for (const t of ['move', 'edit']) { const a = byTrack(t); let r = 0; for (let i = 1; i < a.length; i++) if (a[i] === a[i - 1] && a[i] !== '-') r++; console.log(t, 'same advice as previous set of the track', r, 'of', a.length, 'kinds', JSON.stringify(a.reduce((m, x) => ((m[x.split(' ').slice(0, 2).join(' ')] = (m[x.split(' ').slice(0, 2).join(' ')] ?? 0) + 1), m), {}))); }
const contra = stats.setEnds.filter((s) => { const imp = s.shown.find((x) => x.startsWith('improved'))?.split(' ')[1]; const adv = s.shown.find((x) => x.startsWith('advice weakest'))?.split(' ')[2]; return imp && imp === adv; }).length;
console.log('improved X and next-to-work-on X in the same set end:', contra);
if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, JSON.stringify(data));
