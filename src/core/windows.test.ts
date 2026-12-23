import { describe, expect, it } from 'vitest';
import { WINDOW_FILES, WINDOW_LEVELS } from '../levels/windows';
import { WINDOW_COMMANDS, coachWindows, goalMet, layoutText, panes, parseLayout, readWindowKey, runWindow, shortestWindows, windowKeys, type WindowCommand } from './windows';
import { addWindowPlay, emptyWindows, parseWindows } from './windowsSave';

const run = (start: string, cmds: string) => layoutText([...cmds].reduce((s, c) => runWindow(s, c as WindowCommand), parseLayout(start)));

// Every expected layout here is what Vim 9.1 does (scripts/windows-vim.ts compares thousands more).
describe('window commands', () => {
  it('splits above and on the left, and joins a row that is there', () => {
    expect(run('a', 'v')).toBe('a*|a');
    expect(run('a', 's')).toBe('a*/a');
    expect(run('a|b*', 'v')).toBe('a|b*|b');
    expect(run('a|b*', 's')).toBe('a|(b*/b)');
  });
  it('moves by direction and stays at the edge', () => {
    expect(run('a*|b', 'l')).toBe('a|b*');
    expect(run('a|b*', 'l')).toBe('a|b*');
    expect(run('a|(b/c*)', 'h')).toBe('a*|(b/c)');
    // Into a column: the window level with the cursor.
    expect(run('(a/b*)|(c/d)', 'l')).toBe('(a/b)|(c/d*)');
    expect(run('a*|(b/c)', 'l')).toBe('a|(b*/c)');
  });
  it('goes around with w', () => {
    expect(run('a*|(b/c)', 'ww')).toBe('a|(b/c*)');
    expect(run('a*|(b/c)', 'www')).toBe('a*|(b/c)');
  });
  it('closes into the next window, or the one before at the end', () => {
    expect(run('a*|b|c', 'c')).toBe('b*|c');
    expect(run('a|b|c*', 'c')).toBe('a|b*');
    expect(run('a|(b*/c)', 'c')).toBe('a|c*');
    // The rest of a column joins the row around it.
    expect(run('a|((b|c)/d*)', 'c')).toBe('a|b*|c');
    expect(run('a', 'c')).toBe('a*');
  });
  it('keeps only this one', () => expect(run('a|(b*/c)', 'o')).toBe('b*'));
});

describe('window levels', () => {
  it.each(WINDOW_LEVELS.map((l) => [l.id, l] as const))('%s: the recommended path works and is the shortest', (_, l) => {
    let s = parseLayout(l.start);
    expect(layoutText(s)).toBe(l.start);
    let goal = 0;
    for (const c of l.recommended.commands) {
      expect(l.allowed).toContain(c);
      const next = runWindow(s, c);
      expect(next).not.toBe(s);
      s = next;
      if (goalMet(s, l.goals[goal]!)) goal++;
    }
    expect(goal).toBe(l.goals.length);
    expect(shortestWindows(parseLayout(l.start), l.goals, l.allowed)!.length).toBe(l.recommended.commands.length);
    for (const g of [l.start, ...l.goals.flatMap((x) => ('layout' in x ? [x.layout] : []))])
      for (const p of panes(parseLayout(g).layout)) expect(WINDOW_FILES[p.file], p.file).toBeDefined();
  });
  it('teaches each command once, before it is needed', () => {
    const known = new Set<string>();
    for (const l of WINDOW_LEVELS) {
      for (const c of l.newCommands) known.add(c.keys.slice('<C-w>'.length));
      for (const c of l.allowed) expect(known, `${l.id} ${c}`).toContain(c);
    }
    expect([...known].sort()).toEqual([...WINDOW_COMMANDS].sort());
  });
  it('closing one by one is as slow as the text says', () => {
    const l = WINDOW_LEVELS.find((x) => x.id === 'win-only')!;
    const slow = shortestWindows(parseLayout(l.start), l.goals, l.allowed.filter((c) => c !== 'o'))!;
    expect(windowKeys(slow).length).toBeGreaterThanOrEqual(8);
  });
  it('has Chinese for every text, with the same commands', () => {
    const codes = (t: string) => [...t.matchAll(/`([^`]+)`/g)].map((m) => m[1]).sort();
    for (const l of WINDOW_LEVELS)
      for (const t of [l.title, ...l.intro, ...l.newCommands.map((c) => c.description), l.recommended.reason, ...l.hints]) {
        expect(t['zh-TW'], t.en).toBeTruthy();
        expect(codes(t['zh-TW']!), t.en).toEqual(codes(t.en));
      }
  });
});

describe('window coach', () => {
  const level = WINDOW_LEVELS.find((l) => l.id === 'win-around')!;
  it('compares each goal with the shortest way from where the player stood', () => {
    const parts = coachWindows(level, windowKeys(['k', 'h', 'j', 'k', 'l', 'j']));
    expect(parts.map((p) => [p.goal, p.used.length, p.shortest.join('')])).toEqual([
      [0, 6, '<C-w>h'],
      [1, 2, '<C-w>k'],
      [2, 2, '<C-w>l'],
      [3, 2, '<C-w>j'],
    ]);
  });
  it('counts a cancelled Ctrl-W and a move at the edge', () => {
    const parts = coachWindows(level, ['<C-w>', '<Esc>', '<C-w>', 'l', '<C-w>', 'h']);
    expect(parts[0]!.used.length).toBe(6);
  });
});

describe('window keys', () => {
  const e = (key: string, ctrlKey = false) => ({ key, ctrlKey, altKey: false, metaKey: false });
  it('reads Ctrl-W, then a letter with or without Ctrl', () => {
    expect(readWindowKey(e('w', true), false)).toEqual({ kind: 'prefix' });
    expect(readWindowKey(e('W', true), false)).toEqual({ kind: 'prefix' });
    expect(readWindowKey(e('w'), false)).toEqual({ kind: 'other' });
    expect(readWindowKey(e('w', true), true)).toEqual({ kind: 'command', key: 'w' });
    expect(readWindowKey(e('v', true), true)).toEqual({ kind: 'command', key: 'v' });
    expect(readWindowKey(e('q'), true)).toEqual({ kind: 'command', key: 'c' });
  });
  it('forgets Ctrl-W on Esc and Ctrl-C, as Vim does', () => {
    expect(readWindowKey(e('Escape'), true)).toEqual({ kind: 'cancel' });
    expect(readWindowKey(e('c', true), true)).toEqual({ kind: 'cancel' });
  });
});

describe('window results', () => {
  it('keeps the best of this version', () => {
    const level = { id: 'a', version: 1 };
    let s = addWindowPlay(emptyWindows(), level, 6, 4, 0);
    expect(s.best.a).toEqual({ version: 1, keys: 6, stars: 2 });
    s = addWindowPlay(s, level, 4, 4, 1);
    expect(s.best.a).toEqual({ version: 1, keys: 4, stars: 2 });
    s = addWindowPlay(s, level, 9, 4, 0);
    expect(s.best.a).toEqual({ version: 1, keys: 4, stars: 2 });
    expect(addWindowPlay(s, { id: 'a', version: 2 }, 9, 4, 0).best.a).toEqual({ version: 2, keys: 9, stars: 1 });
    expect(parseWindows(JSON.stringify(s))).toEqual(s);
  });
  it('starts fresh from anything unreadable', () => {
    for (const t of [null, '', '{', '[]', '{"v":2}', '{"v":1,"best":{"a":{"keys":"x"}}}']) expect(parseWindows(t)).toEqual(emptyWindows());
  });
});
