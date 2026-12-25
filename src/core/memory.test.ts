import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, LEVELS, levelById } from '../levels';
import { FRESH } from '../levels/fresh';
import { freshId, freshOf, hasFresh } from './fresh';
import { splitCommands } from './commands';
import { addDays, dayNumber } from './daily';
import { fromMemory } from './fromMemory';
import { FADE_DAYS, REVIEWS_A_DAY, applyReview, oneMore, reviewMode, reviewOutcome, reviewQueue } from './review';
import { starsFor } from './scoring';
import { addRecord, emptySave, migrate, type SaveData } from './storage';
import type { Level, PlayMode, PlayRecord } from './types';

const at = (day: string, time = '10:00:00.000') => `${day}T${time}Z`;

function record(level: Level, day: string, opts: { keys?: readonly string[]; hintsUsed?: number; mode?: PlayMode; completed?: boolean } = {}): PlayRecord {
  const keys = opts.keys ?? level.recommended.keys;
  const completed = opts.completed ?? true;
  const hintsUsed = opts.hintsUsed ?? 0;
  return {
    levelId: level.id,
    levelVersion: level.version,
    startedAt: at(day),
    keys: keys.map((key, i) => ({ key, t: i })),
    totalKeys: keys.length,
    stars: starsFor(completed, keys.length, level.recommended.keys.length, hintsUsed),
    completed,
    hintsUsed,
    ...(opts.mode ? { mode: opts.mode } : {}),
  };
}

const level = (id: string) => (levelById(id) ?? FRESH.find((l) => l.id === id))!;
/** Every level up to and including one, played perfectly on a day. */
function playedTo(id: string, day: string): SaveData {
  let save = emptySave();
  for (const l of LEVELS.slice(0, LEVELS.indexOf(level(id)) + 1)) save = addRecord(save, record(l, day));
  return save;
}
const open = (save: SaveData) => LEVELS.filter((l, i) => save.best[l.id] || i === 0 || save.best[LEVELS[i - 1]!.id]);
const queue = (save: SaveData, today: string, endlessLast?: Record<string, string>) => reviewQueue(save, open(save), levelById, today, null, undefined, endlessLast);
const review = (save: SaveData, item: ReturnType<typeof queue>[number], day: string, keys?: readonly string[]) => {
  const r = record(level(item.levelId), day, { mode: reviewMode(item), ...(keys ? { keys } : {}) });
  return applyReview(addRecord(save, r), r, new Date(at(day, '10:01:00.000')), levelById);
};

describe('commands that nobody asks for', () => {
  it('come back after a week, even to a player with three stars everywhere', () => {
    const save = playedTo('repeat-find', '2026-12-01');
    expect(queue(save, addDays('2026-12-01', FADE_DAYS - 1))).toEqual([]);
    const items = queue(save, addDays('2026-12-01', FADE_DAYS));
    expect(items).toHaveLength(REVIEWS_A_DAY);
    expect(items.every((i) => i.reason.kind === 'rusty' && !i.blind)).toBe(true);
  });

  it('stay away while endless practice asks for them', () => {
    const save = playedTo('repeat-find', '2026-12-01');
    const all = (last?: Record<string, string>) => reviewQueue(save, open(save), levelById, '2026-12-10', null, 99, last).map((i) => i.command);
    // t and T are taught on one level, which is one review.
    const till = (list: string[]) => list.filter((c) => c === 't' || c === 'T');
    expect(till(all())).toHaveLength(1);
    expect(till(all({ t: '2026-12-08', T: '2026-12-08' }))).toEqual([]);
    expect(all({ t: '2026-12-08', T: '2026-12-08' })).toContain('f');
  });

  it('endless practice puts them off by one week at most, and the row says why (stage 135)', () => {
    const save = playedTo('repeat-find', '2026-12-01');
    const till = (today: string, last: Record<string, string>) => reviewQueue(save, open(save), levelById, today, null, 99, last).filter((i) => i.command === 't' || i.command === 'T');
    // Drilled every day: still away two weeks after the path used it last, then back.
    const daily = (today: string) => ({ t: addDays(today, -1), T: addDays(today, -1) });
    expect(till(addDays('2026-12-01', 2 * FADE_DAYS - 1), daily(addDays('2026-12-01', 2 * FADE_DAYS - 1)))).toEqual([]);
    const back = till(addDays('2026-12-01', 2 * FADE_DAYS), daily(addDays('2026-12-01', 2 * FADE_DAYS)));
    expect(back).toHaveLength(1);
    expect(back[0]!.reason).toMatchObject({ kind: 'rusty', drilled: true });
    // Without endless practice the row keeps its old reason.
    expect(till('2026-12-10', {})[0]!.reason).not.toHaveProperty('drilled');
  });

  it('a due card waits one more wait for endless practice, not for ever (stage 135)', () => {
    let save = playedTo('repeat-find', '2026-12-01');
    const item = queue(save, '2026-12-10')[0]!;
    save = review(save, item, '2026-12-10');
    const card = save.review[item.command]!;
    const wait = dayNumber(card.due) - dayNumber('2026-12-10');
    const ask = (today: string) => reviewQueue(save, open(save), levelById, today, null, 99, { [item.command]: addDays(today, -1) }).find((i) => i.command === item.command);
    expect(ask(card.due)).toBeUndefined();
    expect(ask(addDays(card.due, wait - 1))).toBeUndefined();
    expect(ask(addDays(card.due, wait))?.reason).toMatchObject({ kind: 'due', drilled: true });
    // Only the box is kept: nothing taken away.
    expect(save.review[item.command]!.box).toBe(card.box);
  });

  it('wait longer when they are still known, and start over when they are not', () => {
    const save = playedTo('repeat-find', '2026-12-01');
    const item = queue(save, '2026-12-10')[0]!;
    expect(review(save, item, '2026-12-10').review[item.command]).toMatchObject({ box: 2, due: '2026-12-17' });
    const slow = [...level(item.levelId).recommended.keys, 'h', 'l', 'h', 'l'];
    expect(review(save, item, '2026-12-10', slow).review[item.command]).toMatchObject({ box: 0, due: '2026-12-11' });
  });

  it('are all asked for again within weeks of a perfect run through the path', () => {
    let save = emptySave();
    const day = (n: number) => addDays('2026-12-01', n);
    const last = new Map<string, number>();
    const finished = new Map<string, number>();
    const DAYS = 120;
    let next = 0;
    for (let n = 0; n < DAYS; n++) {
      const seen = (l: Level) => splitCommands(l.recommended.keys).forEach((c) => c.parts.forEach((p) => last.set(p, n)));
      for (;;) {
        const item = queue(save, day(n))[0];
        if (!item) break;
        save = review(save, item, day(n));
        seen(level(item.levelId));
      }
      for (let k = 0; k < 5 && next < LEVELS.length; k++, next++) {
        const l = LEVELS[next]!;
        save = addRecord(save, record(l, day(n)));
        seen(l);
        for (const c of l.newCommands.flatMap((x) => x.keys.split(' '))) if (!finished.has(c)) finished.set(c, n);
      }
    }
    // u, Esc and :wq are part of every session; the rest needs asking for.
    const forgotten = [...finished.keys()].filter((c) => !['u', '<Esc>', ':wq', '1-9', 'h', 'j', 'k', 'l', 'i'].includes(c) && (last.get(c) ?? -1) <= finished.get(c)!);
    // Taught beside a twin, and in no suggested path: nothing to practice them on.
    const twins = LEVELS.flatMap((l) => l.newCommands.flatMap((x) => x.keys.split(' '))).filter((c) => c !== '1-9' && !LEVELS.some((l) => splitCommands(l.recommended.keys).some((u) => u.parts.includes(c))));
    expect(forgotten.filter((c) => !twins.includes(c))).toEqual([]);
  });
});

describe('levels done with the full hint', () => {
  it('come back on a later day, also when they were done again at once with three stars', () => {
    const l = level('repeat-find');
    let save = playedTo('till-t', '2026-12-01');
    save = addRecord(save, record(l, '2026-12-01', { hintsUsed: 2, completed: false, keys: [] }));
    save = addRecord(save, record(l, '2026-12-01'));
    expect(queue(save, '2026-12-01')).toEqual([]);
    expect(queue(save, '2026-12-02').map((i) => [i.command, i.reason])).toEqual([
      // ; and , are one level, so one review.
      [',', { kind: 'hinted', levelId: 'repeat-find' }],
    ]);
  });

  it('do not come back once the command was used without a hint on a later day, or for the first hint only', () => {
    const l = level('repeat-find');
    const base = playedTo('till-t', '2026-12-01');
    const hint = (hintsUsed: number) => addRecord(base, record(l, '2026-12-01', { hintsUsed }));
    expect(queue(addRecord(hint(2), record(l, '2026-12-02')), '2026-12-03')).toEqual([]);
    expect(queue(hint(1), '2026-12-02')).toEqual([]);
  });
});

describe('reviews from memory', () => {
  const due = (box: number): SaveData => ({ ...playedTo('sub-challenge', '2026-12-01'), review: { ';': { box, due: '2026-12-05', last: at('2026-12-02') }, f: { box, due: '2026-12-05', last: at('2026-12-02') } } });

  it('start after a review went well, and later move to a level that does not teach the command', () => {
    expect(queue(due(0), '2026-12-05').some((i) => i.blind)).toBe(false);
    const seen = (box: number) => queue(due(box), '2026-12-05').map((i) => [i.command, i.blind, level(i.levelId).newCommands.length > 0]);
    expect(seen(1)).toEqual([
      [';', true, true],
      ['f', true, true],
    ]);
    expect(seen(2)).toEqual([
      [';', true, true], // the only other level with ; is a long one
      ['f', true, false],
    ]);
  });

  it('show nothing that names the command before a hint', () => {
    for (const l of LEVELS) {
      for (const c of new Set(splitCommands(l.recommended.keys).flatMap((u) => u.parts))) {
        const shown = fromMemory(l, c, { en: 'From memory' }, { en: 'Which one?' });
        expect(shown.newCommands, l.id).toEqual([]);
        expect(shown.id).toBe(l.id);
        expect(shown.intro.filter((line) => line.en.includes('`' + c + '`')), `${l.id} ${c}`).toEqual([]);
      }
    }
  });

  it('move on only when the command was used', () => {
    const l = level('repeat-find');
    const mode: PlayMode = { kind: 'review', command: ';', blind: true };
    const other = { ...record(l, '2026-12-05', { mode }), keys: ['f', ','].map((key, t) => ({ key, t })), stars: 3 };
    expect(reviewOutcome(record(l, '2026-12-05', { mode }))).toBe('good');
    expect(reviewOutcome(other)).toBe('otherWay');
    expect(reviewOutcome(record(l, '2026-12-05', { mode, hintsUsed: 1 }))).toBe('again');
    const after = (r: PlayRecord) => applyReview(due(1), r, new Date(at('2026-12-05'))).review[';'];
    expect(after(record(l, '2026-12-05', { mode }))).toMatchObject({ box: 2, due: '2026-12-12' });
    expect(after(other)).toMatchObject({ box: 1, due: '2026-12-08' });
  });

  it('keep their mark in the save', () => {
    const save = addRecord(emptySave(), record(level('repeat-find'), '2026-12-05', { mode: { kind: 'review', command: ';', blind: true } }));
    expect(migrate(JSON.parse(JSON.stringify(save))).records[0]!.mode).toEqual({ kind: 'review', command: ';', blind: true });
  });
});

describe('second texts for reviews', () => {
  const card = (command: string, box: number): SaveData => ({ ...playedTo('select-challenge', '2026-12-01'), review: { [command]: { box, due: '2026-12-02', last: at('2026-12-01') } } });
  const item = (command: string, box: number) => reviewQueue(card(command, box), LEVELS, levelById, '2026-12-02', null, 99).find((i) => i.command === command)!;

  it('are the ones that are listed', () => {
    const ids = LEVELS.filter((l) => hasFresh(l.id)).map((l) => freshId(l.id));
    expect(FRESH.map((l) => l.id).sort()).toEqual(ids.sort());
    expect(FRESH.map((l) => freshOf(l.id))).not.toContain(null);
    expect(freshOf('open-o')).toBeNull();
  });

  it('take over from the teaching level after two good reviews', () => {
    expect(item('dd', 1).levelId).not.toMatch(/~/);
    expect(item('gv', 1)).toMatchObject({ levelId: 'select-again', blind: true });
    expect(item('gv', 2)).toMatchObject({ levelId: 'select-again~2', blind: true });
  });

  it('move the card on when the command was used, also under its other name, and keep no best result', () => {
    for (const [command, id] of [['gv', 'select-again~2'], ['cc', 'quick-cc~2'], ['S', 'quick-cc~2']] as const) {
      const r = record(level(id), '2026-12-02', { mode: { kind: 'review', command, blind: true } });
      const save = applyReview(addRecord(card(command, 2), r), r, new Date(at('2026-12-02')), levelById);
      expect(save.review[command]!.box).toBe(3);
      expect(save.best[id]).toBeUndefined();
    }
  });

  /** Reviews that still show the teaching level: each has a reason. */
  const SAME_TEXT = [
    '@@', // @a does the same, and the last challenge asks for it
    'ge', // endless practice has rounds for these three
    '<C-d>',
    '<C-u>',
  ];
  it('leave no command that is only ever asked for in the text that taught it', () => {
    const list: string[] = [];
    for (const l of LEVELS)
      for (const raw of l.newCommands.flatMap((x) => x.keys.split(' '))) {
        const c = raw === '1-9' ? 'count' : raw;
        const i = LEVELS.some((m) => splitCommands(m.recommended.keys).some((u) => u.parts.includes(c))) ? item(c, 2) : undefined;
        if (i && level(i.levelId).newCommands.length > 0 && !list.includes(c)) list.push(c);
      }
    expect(list).toEqual(SAME_TEXT);
  });
});

describe('what a command is for after its own level', () => {
  /**
   * Commands that no later level or real task needs without naming them in its text. Reviews and endless
   * practice bring them back; the rest are twins of a command that is needed (cc and S, N and n).
   */
  const ONLY_REVIEWS = "<Esc> u T <C-r> aw i[ < gu guu gUU m ' cc a( a[ a{ ge gE _ | <C-d> <C-u> <C-i> gi g; i<C-u> == <C-r>+";

  it('is known for every command, so a new chapter does not add one that is never needed again by accident', () => {
    const names = (l: Level, c: string) => JSON.stringify([l.title, l.intro]).includes('`' + JSON.stringify(c).slice(1, -1));
    const needs = (l: Level, c: string) => splitCommands(l.recommended.keys).some((u) => u.parts.includes(c));
    const list: string[] = [];
    for (const l of LEVELS) {
      for (const raw of l.newCommands.flatMap((x) => x.keys.split(' '))) {
        const c = raw === '1-9' ? 'count' : raw;
        if (list.includes(c)) continue;
        const later = ALL_LEVELS.filter((m) => m !== l && !(LEVELS.includes(m) && LEVELS.indexOf(m) < LEVELS.indexOf(l)));
        if (!later.some((m) => needs(m, c) && !names(m, c))) list.push(c);
      }
    }
    expect(list.join(' ')).toBe(ONLY_REVIEWS);
  });
});

describe('at the end of the path (stage 121)', () => {
  const LAST = LEVELS.at(-1)!.id;
  const done = playedTo(LAST, '2026-12-01');

  it('a review asks for several commands at once, and none of them is listed again', () => {
    const all = (save: SaveData) => reviewQueue(save, open(save), levelById, '2026-12-20', null, 999);
    const { [LAST]: _, ...best } = done.best;
    const before = all({ ...done, best });
    const items = all(done);
    expect(items.length).toBeLessThan(before.length * 0.75);
    const needs = (id: string) => new Set(splitCommands(level(id).recommended.keys).flatMap((u) => u.parts));
    for (const i of items) expect(needs(i.levelId)).toContain(i.command);
    // Everything that was waiting is asked for by some text of the list.
    const asked = new Set(items.flatMap((i) => [...needs(i.levelId), ...level(i.levelId).newCommands.flatMap((c) => c.keys.split(' ')), i.command]));
    expect(before.map((i) => i.command).filter((c) => !asked.has(c))).toEqual([]);
  });

  it('a good play of a mixed text settles every waiting command it needed; a weak one only its own', () => {
    const item = reviewQueue(done, open(done), levelById, '2026-12-20', null, 999).find((i) => level(i.levelId).newCommands.length === 0)!;
    const settled = Object.keys(review(done, item, '2026-12-20').review);
    expect(settled).toContain(item.command);
    expect(settled.length).toBeGreaterThan(1);
    expect(Object.keys(review(done, item, '2026-12-20', Array(60).fill('l')).review)).toEqual([item.command]);
  });

  it('the same review again on the same day does not send the command further away', () => {
    const item = { command: 'f', levelId: 'find-f', reason: { kind: 'due', daysSince: 14, box: 3 } } as const;
    const once = review({ ...done, review: { f: { box: 3, due: '2026-12-20', last: at('2026-12-06') } } }, item, '2026-12-20');
    expect(once.review.f).toMatchObject({ box: 4, due: '2027-01-19' });
    expect(review(review(once, item, '2026-12-20'), item, '2026-12-20').review.f).toEqual(once.review.f);
  });

  it('a command that is still known after the longest wait waits twice as long, up to four months', () => {
    let save: SaveData = { ...done, review: { f: { box: 4, due: '2026-12-20', last: at('2026-11-20') } } };
    const waits: number[] = [];
    let day = '2026-12-20';
    for (let i = 0; i < 3; i++) {
      save = review(save, { command: 'f', levelId: 'find-f', reason: { kind: 'due', daysSince: 30, box: 4 } }, day);
      waits.push(dayNumber(save.review.f!.due) - dayNumber(day));
      day = save.review.f!.due;
    }
    expect(waits).toEqual([60, 120, 120]);
  });
});

describe('a day of reviews (stage 111)', () => {
  /** The path played well up to paragraphs, then the counts, f and w left out on a later day. */
  const slips = (day: string) => {
    let save = playedTo('paragraphs', '2026-12-01');
    for (const id of ['counts', 'find-f', 'move-w-b']) save = addRecord(save, record(level(id), day, { keys: Array(40).fill('l') }));
    return save;
  };
  const kinds = (save: SaveData, today: string) => queue(save, today).map((i) => i.reason.kind);

  it('has one command left out lately at most while others wait, also after some are done', () => {
    let save = slips('2026-12-09');
    expect(kinds(save, '2026-12-10')).toEqual(['missed', 'rusty', 'rusty']);
    const [missed, old] = queue(save, '2026-12-10');
    // What the list shows stays there, whichever is done first.
    const oldFirst = review(save, old!, '2026-12-10');
    expect(queue(oldFirst, '2026-12-10').map((i) => i.reason.kind)).toEqual(['missed', 'rusty']);
    save = review(save, missed!, '2026-12-10');
    expect(kinds(save, '2026-12-10')).toEqual(['rusty', 'rusty']);
  });

  it('has one more for a player who asks, the latest first, and never the same thing twice', () => {
    let save = slips('2026-12-09');
    let minute = 1;
    // Each at its own time: cards with the same time are one review.
    const play = (item: ReturnType<typeof queue>[number], keys?: readonly string[]) => {
      const r = record(level(item.levelId), '2026-12-10', { mode: reviewMode(item), ...(keys ? { keys } : {}) });
      save = applyReview(addRecord(save, r), r, new Date(at('2026-12-10', `10:${String(minute++).padStart(2, '0')}:00.000`)), levelById);
    };
    const more = () => oneMore(save, open(save), levelById, '2026-12-10');
    expect(more()).toBeNull();
    for (let i = 0; i < 3; i++) play(queue(save, '2026-12-10')[0]!);
    expect(queue(save, '2026-12-10')).toEqual([]);
    const due = reviewQueue(save, open(save), levelById, '2026-12-10', null, 99);
    const seen: string[] = [];
    for (let next = more(); next; next = more()) {
      // What was left out only yesterday waits until nothing older is due.
      if (seen.length === 0) expect(next.reason.kind).toBe('rusty');
      expect(seen).not.toContain(next.levelId);
      seen.push(next.levelId);
      play(next, Array(40).fill('l'));
    }
    expect(seen.length).toBeGreaterThan(2);
    expect(seen.length).toBeLessThanOrEqual(due.length);
  });

  it('is all for commands left out when nothing else waits', () => {
    expect(kinds(slips('2026-12-02'), '2026-12-03')).toEqual(['missed', 'missed', 'missed']);
  });

  it('counts only what was left out since the last review', () => {
    let save = slips('2026-12-02');
    const item = queue(save, '2026-12-03')[0]!;
    save = review(save, item, '2026-12-03');
    save = addRecord(save, record(level('counts'), '2026-12-04', { keys: Array(40).fill('l') }));
    const again = reviewQueue(save, open(save), levelById, '2026-12-05', null, 99).find((i) => i.command === 'count');
    expect(again?.reason).toMatchObject({ kind: 'missed', misses: item.command === 'count' ? 1 : 2 });
  });

  it('asks later for a command the player thought of on a level that does not teach it', () => {
    let save = slips('2026-12-02');
    const has = (s: SaveData, c: string) => reviewQueue(s, open(s), levelById, '2026-12-05', null, 99).some((i) => i.command === c);
    expect(has(save, 'f')).toBe(true);
    // Replaying the level that teaches it says little; the chapter's challenge names nothing.
    expect(has(addRecord(save, record(level('find-f'), '2026-12-04')), 'f')).toBe(true);
    save = addRecord(save, record(level('find-challenge'), '2026-12-04'));
    expect(has(save, 'f')).toBe(false);
    expect(has(save, 'b')).toBe(true);
  });

  it('still asks for a command after a play from a clock that was a year ahead', () => {
    let save = addRecord(slips('2026-12-02'), record(level('find-challenge'), '2027-12-04'));
    const has = () => reviewQueue(save, open(save), levelById, '2026-12-05', null, 99).some((i) => i.command === 'f');
    expect(has()).toBe(true);
    save = { ...save, review: { f: { box: 0, due: '2026-12-04', last: '2026-12-03T00:00:00.000Z' } } };
    expect(has()).toBe(true);
  });
});
