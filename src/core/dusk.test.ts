import { describe, expect, it } from 'vitest';
import { rng } from '../levels/kata';
import { LEVELS } from '../levels';
import { textEquals } from './goals';
import { ROAD_STEPS, biggestLoss, hasRoad, knownOf, lightOf, roadsFrom, shortcut, brighter, MAX_LIGHT, type Road, type Step } from './dusk';
import { MAX_RUNS, addRun, emptyDusk, joinDusk, readDusk } from './duskData';
import { EDIT_LADDER, LADDER, emptyEndless, parseEndless, type Round } from './endless';
import { ownAfter, sinceReset } from './endlessMerge';
import { combine } from './endlessSync';
import { levelFor, nextTarget } from '../ui/dusk/round';

const learnedTo = (n: number) => new Set(LEVELS.slice(0, n).flatMap((l) => l.allowed));
const round = (best: string, focus: string): Round => ({ text: ['one two'], start: { line: 0, ch: 0 }, goal: { line: 0, ch: 4 }, best: [...best], uses: [focus], focus });
const step = (best: string, focus: string, keys: string, ms = 1000): Step => ({ round: round(best, focus), keys: [...keys], ms });

describe('the light a target brings', () => {
  it('is less on every road, and less with every key too many, but never below nothing', () => {
    expect(lightOf(1, false, 3, 3)).toBeLessThan(lightOf(0, false, 3, 3));
    expect(lightOf(0, false, 3, 4)).toBeLessThan(lightOf(0, false, 3, 3));
    expect(lightOf(0, false, 3, 99)).toBe(0);
    // Shorter than the suggested edit: no more than the full light.
    expect(lightOf(0, true, 5, 3)).toBe(lightOf(0, true, 5, 5));
  });
  it('ends every run: on a late road even the quickest player gets less than they spend', () => {
    expect(lightOf(25, false, 3, 3)).toBeLessThan(3 * 100);
  });
});

describe('a lot of light', () => {
  it('a gift may go over the most, a target never lowers it, and a camp in broad daylight is a shortcut', () => {
    expect(brighter(MAX_LIGHT - 1000, 5000)).toBe(MAX_LIGHT);
    expect(brighter(MAX_LIGHT + 3000, 5000)).toBe(MAX_LIGHT + 3000);
    expect(shortcut(MAX_LIGHT)).toBe(true);
    expect(shortcut(MAX_LIGHT - 5000)).toBe(false);
  });
});

describe('roads', () => {
  it('ask only for what the player knows', () => {
    for (const n of [0, 12, 20, 60, LEVELS.length]) {
      const learned = learnedTo(n);
      const known = knownOf(emptyEndless(), learned);
      const random = rng(n + 1);
      let last: string | null = null;
      for (let i = 0; i < 60; i++) {
        const roads: Road[] = roadsFrom(emptyEndless(), known, last, i % 30, random);
        expect(roads).toHaveLength(2);
        expect(roads[0]!.gift).not.toBe(roads[1]!.gift);
        expect(roads[0]!.id).not.toBe(roads[1]!.id);
        for (const r of roads) {
          expect(r.id).not.toBe(last);
          for (const c of r.commands) expect(r.kind === 'move' ? known.moves : known.edits).toContain(c);
        }
        last = roads[i % 2]!.id;
      }
    }
  });
  it('someone who starts the path is not asked for what it has not taught', () => {
    const { moves, edits } = knownOf(emptyEndless(), learnedTo(12));
    expect(moves).not.toContain('gE');
    expect(edits).not.toContain('cgn');
  });
  it('everything can come up for someone who knows it all', () => {
    const known = knownOf(emptyEndless(), learnedTo(LEVELS.length));
    const random = rng(3);
    const asked = new Set<string>();
    for (let i = 0; i < 400; i++) for (const r of roadsFrom(emptyEndless(), known, null, 0, random)) r.commands.forEach((c) => asked.add(c));
    expect([...LADDER, ...EDIT_LADDER].filter((c) => !asked.has(c))).toEqual([]);
  });
  it('the command that cost the last run most is on one of the first roads, with more light than one the player masters', () => {
    const d = emptyEndless();
    for (const c of ['w', 'b', 'e', 'ge']) d.skills[c] = Array.from({ length: 12 }, () => ({ e: 1, t: 300 }));
    const known = knownOf(d, learnedTo(60));
    for (let i = 0; i < 20; i++) {
      const roads = roadsFrom(d, known, null, 0, rng(i + 1), 'f');
      expect(roads.some((r) => r.commands.includes('f'))).toBe(true);
    }
    const both = Array.from({ length: 200 }, (_, i) => roadsFrom(d, known, null, 0, rng(i + 1))).filter((two) => two.some((r) => r.id === 'words'));
    expect(both.length).toBeGreaterThan(0);
    for (const two of both) expect(two.find((r) => r.id === 'words')!.gift).toBeLessThan(two.find((r) => r.id !== 'words')!.gift);
  });
});

describe('targets', () => {
  it('can be made for every command, on early and late roads, and the suggested keys use only what is allowed', () => {
    const learned = learnedTo(LEVELS.length);
    const data = emptyEndless();
    const known = knownOf(data, learned);
    const random = rng(11);
    for (const c of [...LADDER, ...EDIT_LADDER]) {
      const kind = known.moves.includes(c) ? 'move' : 'edit';
      const road: Road = { id: c, kind, commands: [c], gift: 0 };
      const r = nextTarget(null, { data, known, road, n: 4, today: '2027-01-01', random, seen: new Set() });
      expect(r.best.length, c).toBeGreaterThan(0);
      const level = levelFor(r, 1, known, 'x');
      expect(level.kind, c).toBe(kind);
      if (r.target) expect(textEquals(r.text, r.target), c).toBe(false);
    }
  }, 60_000);
  it('a move road stays on one text and goes on from the last target', () => {
    const data = emptyEndless();
    const known = knownOf(data, learnedTo(40));
    const wish = { data, known, road: { id: 'words', kind: 'move' as const, commands: ['w', 'b'], gift: 0 }, n: 0, today: '2027-01-01', random: rng(5), seen: new Set<readonly string[]>() };
    const a = nextTarget(null, wish);
    const b = nextTarget(a, wish);
    expect(b.text).toBe(a.text);
  });
});

describe('what cost the most light', () => {
  it('names the command left out most, with its worst target', () => {
    const loss = biggestLoss([step('fo', 'f', 'llll'), step('fo', 'f', 'lllllll'), step('ww', 'w', 'lll'), step('j', 'j', 'j')]);
    expect(loss).toEqual({ kind: 'keys', command: 'f', times: 2, extra: 7, keys: [...'lllllll'], best: ['f', 'o'] });
  });
  it('names an edit whole, as the roads do', () => {
    const edit = step('dw', 'dw', 'xxxx');
    expect(biggestLoss([{ ...edit, round: { ...edit.round, target: ['two'] } }])).toMatchObject({ command: 'dw', extra: 2 });
    expect(hasRoad({ moves: ['w'], edits: ['dw'] }, 'dw')).toBe(true);
    expect(hasRoad({ moves: ['w'], edits: [] }, 'dw')).toBe(false);
  });
  it('with no key too many, the slowest, when there is something to compare', () => {
    expect(biggestLoss([step('w', 'w', 'w', 300), step('w', 'w', 'w', 300), step('e', 'e', 'e', 900), step('e', 'e', 'e', 900)])).toEqual({ kind: 'slow', command: 'e', msPerKey: 900 });
    expect(biggestLoss([step('w', 'w', 'w'), step('w', 'w', 'w')])).toBeNull();
    expect(biggestLoss([])).toBeNull();
  });
});

describe('the runs kept', () => {
  const run = (steps: number, date = '2027-01-01') => ({ date, steps });
  it('keep the best, count them all, and only the last ones in the list', () => {
    let d = emptyDusk();
    for (let i = 1; i <= MAX_RUNS + 5; i++) d = addRun(d, run(i === 3 ? 99 : i));
    expect(d.best).toBe(99);
    expect(d.runs).toBe(MAX_RUNS + 5);
    expect(d.last).toHaveLength(MAX_RUNS);
    expect(addRun(d, run(0))).toBe(d);
  });
  it('a save from before has none, and a broken one costs nothing else', () => {
    const { dusk: _, ...old } = { ...emptyEndless(), totalRounds: 7 };
    expect(parseEndless(JSON.stringify(old))).toEqual({ ...emptyEndless(), totalRounds: 7 });
    expect(readDusk({ best: 'x', runs: -1, last: [null, { date: 'no', steps: 3 }, run(4)] })).toEqual({ best: 0, runs: 0, last: [run(4)] });
  });
  it('two devices: added once, the best of both, and a run played on both together is this device’s own', () => {
    const a = { ...emptyEndless(), totalRounds: 5, dusk: addRun(emptyDusk(), run(12)) };
    const b = { ...emptyEndless(), totalRounds: 5, dusk: addRun(emptyDusk(), run(20, '2027-01-02')) };
    const all = combine([a, b]);
    expect(all.dusk).toEqual(joinDusk([a.dusk, b.dusk]));
    expect(all.dusk).toMatchObject({ best: 20, runs: 2 });
    const after = { ...all, dusk: addRun(all.dusk, run(15, '2027-01-03')) };
    const own = ownAfter(b, all, after);
    expect(own.dusk).toMatchObject({ runs: 2, last: [run(20, '2027-01-02'), run(15, '2027-01-03')] });
    expect(combine([a, own]).dusk.runs).toBe(3);
  });
  it('a reset leaves only the runs of later days', () => {
    const d = { ...emptyEndless(), dusk: addRun(addRun(emptyDusk(), run(30)), run(8, '2027-01-03')) };
    expect(sinceReset(d, '2027-01-02T00:00:00Z').dusk).toEqual({ best: 8, runs: 1, last: [run(8, '2027-01-03')] });
  });
});

it('a road is a short stretch', () => expect(ROAD_STEPS).toBe(5));
