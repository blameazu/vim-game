import { describe, expect, it } from 'vitest';
import { parseKeys } from './keys';
import { hasBigCount } from './endlessEdit';
import {
  slowBoost,
  lastPlayed,
  speedsOf,
  DAILY_GOAL,
  LADDER,
  MAX_MISSES,
  MIN_SAMPLES,
  START,
  TARGET_MS_PER_KEY,
  addRound,
  addSession,
  addToSession,
  dayStreak,
  emptyEndless,
  emptySession,
  kpmOf,
  makeRound,
  needsLongText,
  mastery,
  openCommands,
  parseEndless,
  focusWeight,
  LENGTH_BANDS,
  adjustDifficulty,
  finishSet,
  setStats,
  startDifficulty,
  celebratePace,
  paceGoal,
  paceToday,
  recentDays,
  staleBoost,
  weekTrend,
  pickFocus,
  retryFocus,
  summarize,
  type EndlessData,
  type Round,
} from './endless';
import { solveShortest } from './solver';
import { KATA_TEXTS, rng } from '../levels/kata';
import { LONG_TEXTS, MORE_TEXTS } from '../levels/endlessTexts';
import { SCREEN_ROWS } from './motions';

const round = (uses: string[], best = ['w', 'w'], focus = uses[0]!): Round => ({ text: ['a b c'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 4 }, best, uses, focus });
const good = { used: 2, ms: 2 * (TARGET_MS_PER_KEY - 100) };

describe('endless practice', () => {
  it('starts with the first moves open and reads bad data as fresh', () => {
    expect(openCommands(emptyEndless())).toEqual(LADDER.slice(0, START));
    expect(parseEndless('not json')).toEqual(emptyEndless());
    expect(parseEndless(JSON.stringify({ v: 2 }))).toEqual(emptyEndless());
    const kept = parseEndless(JSON.stringify({ ...emptyEndless(), open: 999, totalRounds: 7 }));
    expect(parseEndless(JSON.stringify({ ...emptyEndless(), v: 2, totalRounds: 7 })).totalRounds, 'from a newer version that was taken back').toBe(7);
    expect(kept.open).toBe(LADDER.length);
    expect(kept.totalRounds).toBe(7);
  });

  it('mastery needs efficiency, speed and a few rounds', () => {
    expect(mastery([])).toBe(0);
    const fast = { e: 1, t: TARGET_MS_PER_KEY - 100 };
    expect(mastery(Array(MIN_SAMPLES).fill(fast))).toBe(1);
    expect(mastery([fast])).toBeCloseTo(1 / MIN_SAMPLES);
    expect(mastery(Array(MIN_SAMPLES).fill({ e: 0.5, t: 100 }))).toBeLessThan(1);
    expect(mastery(Array(MIN_SAMPLES).fill({ e: 1, t: TARGET_MS_PER_KEY * 2 }))).toBeCloseTo(0.5);
  });

  it('counts a clear, quick round more, so someone who knows Vim moves on sooner (stage 131)', () => {
    const quick = { e: 1, t: 400 };
    expect(mastery([quick, quick])).toBe(1);
    // Not quick enough, or not the fewest keys: one round each, as before.
    expect(mastery([{ e: 1, t: 600 }, { e: 1, t: 600 }])).toBeCloseTo(2 / MIN_SAMPLES);
    expect(mastery([{ e: 0.9, t: 300 }])).toBeLessThan(1 / MIN_SAMPLES + 0.01);
    // A slow player's raised target does not make their rounds count more.
    expect(mastery([{ e: 1, t: 1000 }, { e: 1, t: 1000 }], 3000)).toBeCloseTo(2 / MIN_SAMPLES);
  });

  it('opens the next move once every open move is mastered', () => {
    let d: EndlessData = emptyEndless();
    let opened: string | null = null;
    for (let i = 0; i < MIN_SAMPLES; i++) ({ data: d, opened } = addRound(d, round(LADDER.slice(0, START)), good, '2026-12-19'));
    expect(opened).toBe(LADDER[START]);
    expect(d.open).toBe(START + 1);
    expect(d.days['2026-12-19']).toBe(MIN_SAMPLES);
  });

  it('a slow or wasteful round does not open anything', () => {
    let d: EndlessData = emptyEndless();
    for (let i = 0; i < MIN_SAMPLES; i++) d = addRound(d, round(LADDER.slice(0, START)), { used: 6, ms: 1000 }, '2026-12-19').data;
    expect(d.open).toBe(START);
  });

  it('a move that is rarely the shortest way stops holding the ladder back', () => {
    let d: EndlessData = emptyEndless();
    const others = LADDER.slice(0, START - 1);
    for (let i = 0; i < MIN_SAMPLES; i++) d = addRound(d, round(others), good, 'd').data;
    expect(d.open).toBe(START);
    const missing = LADDER[START - 1]!;
    for (let i = 0; i < MAX_MISSES; i++) d = addRound(d, round(['h'], ['h', 'h'], missing), good, 'd').data;
    expect(d.open).toBe(START + 1);
  });

  it('focus goes to the weakest open move', () => {
    let d: EndlessData = emptyEndless();
    for (let i = 0; i < MIN_SAMPLES; i++) d = addRound(d, round(LADDER.slice(0, START - 1)), good, 'd').data;
    // A random draw above 0.2 always takes the weakest.
    expect(pickFocus(d, () => 0.5)).toBe(LADDER[START - 1]);
  });

  it('rounds are short, reachable, and their path is the proven shortest', () => {
    const r = rng(3);
    const allowed = LADDER.slice(0, 12);
    for (let i = 0; i < 25; i++) {
      const text = KATA_TEXTS[i % KATA_TEXTS.length]!;
      const focus = allowed[i % allowed.length]!;
      const rd = makeRound(text, { line: 0, ch: 0 }, allowed, focus, r)!;
      expect(rd).not.toBeNull();
      expect(rd.best.length).toBeGreaterThan(0);
      expect(rd.best.length).toBeLessThanOrEqual(8);
      expect(solveShortest(text, rd.start, [rd.goal], allowed)!.keys.length).toBe(rd.best.length);
    }
  });

  it('a round asks for its focus move when it can', () => {
    const r = rng(11);
    let hits = 0;
    for (let i = 0; i < 20; i++) {
      const rd = makeRound(KATA_TEXTS[i % KATA_TEXTS.length]!, { line: 1, ch: 2 }, LADDER.slice(0, 11), 'f', r)!;
      if (rd.uses.includes('f')) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(15);
  });

  it('session numbers: keys per minute, streaks and the day streak', () => {
    let s = emptySession();
    s = addToSession(s, round(['w']), { used: 2, ms: 3000 });
    s = addToSession(s, round(['w']), { used: 2, ms: 3000 });
    s = addToSession(s, round(['w']), { used: 5, ms: 6000 });
    expect(s.streak).toBe(0);
    expect(s.maxStreak).toBe(2);
    expect(kpmOf(s)).toBe(Math.round((6 * 60_000) / 12_000));
    expect(kpmOf(s, 60_000)).toBe(6);
    const d = addSession(emptyEndless(), summarize(s, 'sprint', '2026-12-19', 60_000));
    expect(d.bestSprint).toBe(6);
    expect(d.bestStreak).toBe(2);
    expect(addSession(d, summarize(emptySession(), 'endless', 'x'))).toBe(d);

    const days = { ...emptyEndless(), days: { '2026-12-17': DAILY_GOAL, '2026-12-18': DAILY_GOAL, '2026-12-19': 3 } };
    expect(dayStreak(days, '2026-12-19')).toBe(2);
    expect(dayStreak({ ...days, days: { ...days.days, '2026-12-19': DAILY_GOAL } }, '2026-12-19')).toBe(3);
    expect(dayStreak(days, '2026-12-21')).toBe(0);
  });

  it('focus: weak moves come up far more often than strong ones, and a fresh move first', () => {
    const fast = { used: 2, ms: 2 * (TARGET_MS_PER_KEY - 200) };
    let d: EndlessData = emptyEndless();
    // w is strong, b is weak (twice the keys), the rest are in between.
    for (let i = 0; i < 12; i++) for (const c of LADDER.slice(0, START)) d = addRound(d, round([c]), c === 'b' ? { used: 4, ms: fast.ms } : c === 'w' ? fast : { used: 3, ms: fast.ms }, 'd').data;
    expect(focusWeight(1)).toBeLessThan(focusWeight(0.5) / 5);
    const r = rng(3);
    const count: Record<string, number> = {};
    for (let i = 0; i < 2000; i++) {
      const f = pickFocus(d, r);
      count[f] = (count[f] ?? 0) + 1;
    }
    expect(count['b']!).toBeGreaterThan(3 * (count['w'] ?? 0));
    expect(Object.keys(count).length).toBeGreaterThan(2);
    // A move with no samples yet comes first.
    const fresh = { ...d, open: START + 1 };
    expect(pickFocus(fresh, r)).toBe(LADDER[START]);
  });

  it('a missed move counts as weak and comes back next round', () => {
    const rd = round(['w'], ['w', 'w']);
    // Six l's instead of w w: w was missed.
    const keys = ['l', 'l', 'l', 'l', 'l', 'l'];
    expect(retryFocus(rd, keys, ['l', 'w'])).toBe('w');
    expect(retryFocus(rd, keys, ['l'])).toBeNull();
    expect(retryFocus(rd, ['w', 'w'], ['l', 'w'])).toBeNull();
    // Extra keys but every move used: nothing to retry.
    expect(retryFocus(rd, ['w', 'h', 'l', 'w'], ['h', 'l', 'w'])).toBeNull();
    const a = addRound(emptyEndless(), rd, { used: 6, keys, ms: 3000 }, 'd').data.skills['w']!.at(-1)!;
    const b = addRound(emptyEndless(), rd, { used: 6, ms: 3000 }, 'd').data.skills['w']!.at(-1)!;
    expect(a.e).toBeCloseTo(b.e / 2);
  });

  it('no round needs a count that nobody can see at a glance', () => {
    expect(hasBigCount(parseKeys('21l'))).toBe(true);
    expect(hasBigCount(parseKeys('jj40ge'))).toBe(true);
    expect(hasBigCount(parseKeys('6fa'))).toBe(true);
    // Stage 101: what someone who knows Vim would type. Words up to three, lines up to nine, G a line number, f7 looks for a 7.
    for (const k of ['5w', '4ge', '5E', '12j', '3$', '2*']) expect(hasBigCount(parseKeys(k)), k).toBe(true);
    for (const k of ['3w', '2fa', '9j', '14G', 'f7w', '0w', '6<C-a>']) expect(hasBigCount(parseKeys(k)), k).toBe(false);
    const r = rng(8);
    for (let i = 0; i < 24; i++) {
      const rd = makeRound(KATA_TEXTS[i % KATA_TEXTS.length]!, { line: 1, ch: 2 }, LADDER, LADDER[i]!, r)!;
      expect(hasBigCount(rd.best), rd.best.join('')).toBe(false);
    }
  });

  it('with every move open, a round for any of them uses it and is still the shortest', () => {
    const r = rng(21);
    for (const focus of LADDER) {
      const texts = needsLongText(focus, LADDER) ? LONG_TEXTS : KATA_TEXTS;
      let hits = 0;
      for (let i = 0; i < 6; i++) {
        const rd = makeRound(texts[(i * 5) % texts.length]!, { line: 0, ch: 0 }, LADDER, focus, r)!;
        if (rd.uses.includes(focus)) hits++;
        expect(solveShortest(rd.text, rd.start, [rd.goal], LADDER)!.length, rd.best.join('')).toBe(rd.best.length);
      }
      // From the top-left corner only, a few moves (ge) have fewer targets now that big counts are left out (stage 101);
      // from anywhere, every move is on the path of 39 or 40 rounds in 40.
      expect(hits, focus).toBeGreaterThanOrEqual(4);
    }
  });

  it('half-screen rounds: long texts, targets that ask for <C-d> and <C-u>', () => {
    for (const text of LONG_TEXTS) expect(text.length).toBeGreaterThan(SCREEN_ROWS);
    const r = rng(5);
    for (const focus of ['<C-d>', '<C-u>']) {
      let hits = 0;
      for (let i = 0; i < 20; i++) {
        const text = LONG_TEXTS[i % LONG_TEXTS.length]!;
        const start = { line: focus === '<C-d>' ? 0 : text.length - 1, ch: 0 };
        const rd = makeRound(text, start, LADDER, focus, r)!;
        expect(solveShortest(text, rd.start, [rd.goal], LADDER)!.length).toBe(rd.best.length);
        if (rd.uses.includes(focus)) hits++;
      }
      expect(hits, focus).toBeGreaterThanOrEqual(12);
    }
  });

  it('day log: rounds add up per day and track; old data without it still loads', () => {
    let d: EndlessData = emptyEndless();
    d = addRound(d, round(['w']), { used: 2, ms: 2000 }, '2026-12-20').data;
    d = addRound(d, round(['w']), { used: 4, ms: 4000 }, '2026-12-20').data;
    d = addRound(d, { ...round(['x']), target: ['a'] }, { used: 1, ms: 1000 }, '2026-12-21').data;
    expect(d.log['2026-12-20']!.m).toEqual({ r: 2, k: 4, u: 6, ms: 6000 });
    expect(d.log['2026-12-21']!.e).toEqual({ r: 1, k: 2, u: 1, ms: 1000 });
    expect(d.last['w']).toBe('2026-12-20');
    const back = parseEndless(JSON.stringify(d));
    expect(back.log).toEqual(d.log);
    expect(back.last).toEqual(d.last);
    const old = { ...emptyEndless() } as Partial<EndlessData>;
    delete old.log;
    delete old.last;
    delete old.paceDone;
    expect(parseEndless(JSON.stringify(old)).log).toEqual({});
    expect(parseEndless(JSON.stringify({ ...d, log: { bad: 1, '2026-12-22': { m: { r: 'x' } } }, last: { w: 5 } })).log).toEqual({});
  });

  it('pace goal: the middle of the last days played, beaten once a day', () => {
    let d: EndlessData = emptyEndless();
    const day = (_: string, kpm: number, r = 10) => ({ m: { r, k: kpm * r, u: kpm * r, ms: r * 60_000 } });
    expect(paceGoal(d, '2026-12-23', 'move')).toBeNull();
    d = { ...d, log: { '2026-12-19': day('', 40), '2026-12-20': day('', 50), '2026-12-21': day('', 44, 3), '2026-12-22': day('', 60) } };
    // The day with 3 rounds does not count: 40, 50, 60 -> middle 50 -> goal 50.
    expect(paceGoal(d, '2026-12-23', 'move')).toBe(50);
    expect(paceGoal(d, '2026-12-23', 'edit')).toBeNull();
    // Today: 9 rounds at 60 is not enough rounds yet; the 10th makes it.
    d = { ...d, log: { ...d.log, '2026-12-23': day('', 60, 9) } };
    expect(paceToday(d, '2026-12-23', 'move')).toMatchObject({ kpm: 60, goal: 50, beaten: false });
    expect(celebratePace(d, '2026-12-23', 'move').first).toBe(false);
    d = { ...d, log: { ...d.log, '2026-12-23': day('', 60, 10) } };
    const c = celebratePace(d, '2026-12-23', 'move');
    expect(c.first).toBe(true);
    expect(celebratePace(c.data, '2026-12-23', 'move').first).toBe(false);
    // Weekly speed: this week has the days above, the week before none.
    expect(weekTrend(c.data, '2026-12-23', 'move')).toEqual({ now: 52, before: null });
    expect(recentDays(c.data, '2026-12-23', 'move', 14)).toHaveLength(14);
    expect(recentDays(c.data, '2026-12-23', 'move', 14).at(-1)).toMatchObject({ date: '2026-12-23', kpm: 60 });
  });

  it('moves not practiced for days come up more', () => {
    expect(staleBoost('2026-12-22', '2026-12-23')).toBe(1);
    expect(staleBoost('2026-12-20', '2026-12-23')).toBe(2);
    expect(staleBoost('2026-11-01', '2026-12-23')).toBe(3);
    expect(staleBoost(undefined, '2026-12-23')).toBe(1);
    let d: EndlessData = emptyEndless();
    for (let i = 0; i < 12; i++) for (const c of LADDER.slice(0, START)) d = addRound(d, round([c]), { used: 3, ms: 2000 }, c === 'w' ? '2026-12-01' : '2026-12-22').data;
    const r = rng(4);
    const count = (today: string) => {
      let n = 0;
      for (let i = 0; i < 3000; i++) if (pickFocus(d, r, 'move', today) === 'w') n++;
      return n;
    };
    expect(count('2026-12-23')).toBeGreaterThan(2 * count('2026-12-02'));
  });

  it('more texts: short, no tabs, and rounds with every open move', () => {
    for (const text of MORE_TEXTS) {
      expect(text.length).toBeGreaterThanOrEqual(4);
      expect(text.length).toBeLessThanOrEqual(SCREEN_ROWS);
      for (const line of text) {
        expect(line).not.toMatch(/\t/);
        expect(line.length).toBeLessThanOrEqual(44);
      }
    }
    const r = rng(8);
    for (const text of MORE_TEXTS) {
      const rd = makeRound(text, { line: 0, ch: 0 }, LADDER.slice(0, 18), 'w', r)!;
      expect(solveShortest(text, rd.start, [rd.goal], LADDER.slice(0, 18))!.length).toBe(rd.best.length);
    }
  });

  it('difficulty: three perfect rounds step up, two longer ones in a row step down, and rounds follow the band', () => {
    let d = startDifficulty();
    for (let i = 0; i < 3; i++) d = adjustDifficulty(d, true);
    expect(d.level).toBe(2);
    for (let i = 0; i < 9; i++) d = adjustDifficulty(d, true);
    expect(d.level).toBe(LENGTH_BANDS.length - 1);
    // One slip keeps the level (stage 58); a second in a row steps down; a perfect round between resets it.
    d = adjustDifficulty(d, false);
    expect(d.level).toBe(LENGTH_BANDS.length - 1);
    d = adjustDifficulty(adjustDifficulty(d, true), false);
    expect(d.level).toBe(LENGTH_BANDS.length - 1);
    d = adjustDifficulty(d, false);
    expect(d).toEqual({ level: LENGTH_BANDS.length - 2, up: 0, down: 0 });
    const r = rng(12);
    const average = (open: number, band: readonly [number, number]) => {
      let sum = 0;
      for (let i = 0; i < 20; i++) sum += makeRound(KATA_TEXTS[i % KATA_TEXTS.length]!, { line: 0, ch: 0 }, LADDER.slice(0, open), 'w', r, 5, band)!.best.length;
      return sum / 20;
    };
    // Few moves open: the bands are met. Many open: the top band still gives the longest paths there are.
    expect(average(6, LENGTH_BANDS[0]!)).toBeLessThanOrEqual(3.2);
    expect(average(6, LENGTH_BANDS.at(-1)!)).toBeGreaterThanOrEqual(5);
    expect(average(18, LENGTH_BANDS.at(-1)!)).toBeGreaterThan(average(18, LENGTH_BANDS[0]!) + 0.5);
  });

  it('a set: its own numbers, the best set kept, and the move that improved most', () => {
    let d: EndlessData = emptyEndless();
    const before = { w: 0.2, b: 0.5 };
    let s = emptySession();
    s = addToSession(s, round(['w']), { used: 2, ms: 6000 });
    const start = s;
    for (let i = 0; i < 4; i++) s = addToSession(s, round(['w']), { used: i === 0 ? 4 : 2, ms: 3000 });
    const set = setStats(start, s);
    expect(set).toMatchObject({ rounds: 4, bestKeys: 8, usedKeys: 10, ms: 12_000, perfect: 3 });
    for (let i = 0; i < 6; i++) d = addRound(d, round(['w']), { used: 2, ms: 1000 }, 'd').data;
    const first = finishSet(d, 'move', set, before);
    expect(first.summary).toMatchObject({ kpm: 40, accuracy: 80, perfect: 3, best: 0, record: true });
    expect(first.summary.improved?.command).toBe('w');
    expect(first.data.bestSet.m).toBe(40);
    const second = finishSet(first.data, 'move', { ...set, ms: 24_000 }, before);
    expect(second.summary).toMatchObject({ kpm: 20, best: 40, record: false });
    expect(second.data.bestSet.m).toBe(40);
    expect(parseEndless(JSON.stringify(first.data)).bestSet).toEqual({ m: 40 });
    expect(parseEndless(JSON.stringify({ ...first.data, bestSet: { m: 'x', e: -1 } })).bestSet).toEqual({});
  });
});

describe('what a set and a return show (stage 114)', () => {
  it('a set of mastered moves names the move that got faster, and reads the set against the usual pace', () => {
    let d: EndlessData = emptyEndless();
    for (let i = 0; i < 12; i++) d = addRound(d, round(['w']), { used: 2, ms: 1200 }, 'd').data;
    const speeds = speedsOf(d, 'move');
    expect(Math.round(speeds.w!)).toBe(600);
    const mastered = { w: 1 };
    let after = d;
    for (let i = 0; i < 12; i++) after = addRound(after, round(['w']), { used: 2, ms: 800 }, 'd').data;
    const set = { rounds: 12, bestKeys: 24, usedKeys: 24, ms: 9600, streak: 12, maxStreak: 12, perfect: 12 };
    const { summary } = finishSet(after, 'move', set, mastered, false, { speeds, today: 'd' });
    expect(summary.improved).toBeNull();
    expect(summary.faster).toEqual({ command: 'w', from: 600, to: 400 });
    // No earlier days: no usual pace yet.
    expect(summary.usual).toBeNull();
    // A tenth slower or less is no news.
    expect(finishSet(after, 'move', set, mastered, false, { speeds: { w: 420 } }).summary.faster).toBeNull();
  });

  it('a return names the last day played and its pace', () => {
    const log = { m: { r: 25, k: 100, u: 110, ms: 60_000 } };
    const d: EndlessData = { ...emptyEndless(), log: { '2027-01-02': log, '2027-01-05': log, '2027-01-12': { m: { r: 3, k: 10, u: 10, ms: 6000 } } } };
    expect(lastPlayed(d, '2027-01-12', 'move')).toEqual({ date: '2027-01-05', days: 7, kpm: 100 });
    expect(lastPlayed(d, '2027-01-06', 'move')).toEqual({ date: '2027-01-05', days: 1, kpm: 100 });
    expect(lastPlayed(d, '2027-01-12', 'edit')).toBeNull();
    expect(lastPlayed(d, '2027-01-02', 'move')).toBeNull();
  });
});

describe('slow moves once everything is mastered (stage 116)', () => {
  const samples = (ms: number, e = 1) => Array.from({ length: 12 }, () => ({ e, t: ms }));
  const pool = ['h', 'j', 'k', 'l', 'w'];
  const data = (slow: number, e = 1): EndlessData => ({ ...emptyEndless(), open: 5, skills: { h: samples(300), j: samples(300), k: samples(300), l: samples(300), w: samples(slow, e) } });

  it('asks a slower mastered move more, up to four times', () => {
    expect(slowBoost(data(300), 'w', pool)).toBe(1);
    expect(slowBoost(data(420), 'w', pool)).toBeCloseTo(1.96);
    expect(slowBoost(data(420), 'h', pool)).toBe(1);
    expect(slowBoost(data(5000), 'w', pool)).toBe(1); // not mastered at that speed: nothing changes
  });

  it('changes nothing while a move is still being learned', () => {
    expect(slowBoost(data(420, 0.3), 'w', pool)).toBe(1);
    expect(slowBoost(data(420, 0.3), 'h', pool)).toBe(1);
    const d = data(420, 0.3);
    const picks = (dd: EndlessData) => Array.from({ length: 50 }, (_, i) => pickFocus(dd, rng(i), 'move'));
    expect(picks(d).filter((c) => c === 'w').length).toBeGreaterThan(25);
  });

  it('makes the slow move come up more often in practice', () => {
    const count = (d: EndlessData) => Array.from({ length: 400 }, (_, i) => pickFocus(d, rng(i), 'move')).filter((c) => c === 'w').length;
    expect(count(data(450))).toBeGreaterThan(count(data(300)) * 1.6);
  });
});

describe('moves left out on the path (stage 135)', () => {
  const samples = Array.from({ length: 12 }, () => ({ e: 1, t: 300 }));
  const d: EndlessData = { ...emptyEndless(), open: 6, skills: Object.fromEntries(['h', 'j', 'k', 'l', 'w', 'b'].map((c) => [c, samples])), last: { w: '2027-01-03', b: '2027-01-03' } };
  const share = (weak?: ReadonlyMap<string, string>) => Array.from({ length: 600 }, (_, i) => pickFocus(d, rng(i), 'move', '2027-01-05', undefined, undefined, weak)).filter((c) => c === 'w').length / 600;

  it('are asked more until practiced here on a later day', () => {
    const before = share();
    expect(share(new Map([['w', '2027-01-04']]))).toBeGreaterThan(before * 2);
    // Practiced here since the miss: as before.
    expect(share(new Map([['w', '2027-01-02']]))).toBeCloseTo(before, 5);
  });
});
