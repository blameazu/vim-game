import { describe, expect, it } from 'vitest';
import { demoCommands, demoSteps, type DemoFrame } from './demo';

const frame = (text: string, ch: number, more: Partial<DemoFrame> = {}): DemoFrame => ({ text: text.split('\n'), cursor: { line: 0, ch }, mode: 'normal', selected: [], ...more });
const marks = (steps: ReturnType<typeof demoSteps>) => steps.map((s) => s.marks[0]!.map((m) => `${m.mark} ${s.frame.text[0]!.slice(m.from, m.to)}@${m.from}`));

describe('demoSteps', () => {
  it('marks the letter under the cursor, though any of the equal ones could have gone', () => {
    expect(marks(demoSteps([['x']], [frame('Helllo', 2), frame('Hello', 2)]))).toEqual([[], ['gone l@2'], []]);
  });
  it('tells a changed word from a removed one', () => {
    expect(marks(demoSteps([['g', 'U', 'w']], [frame('max', 0), frame('max', 0), frame('max', 0), frame('MAX', 0)]))[3]).toEqual(['changing max@0']);
  });
  it('keeps every match in sight after a search', () => {
    expect(marks(demoSteps([['*']], [frame('cat dog cat', 0), frame('cat dog cat', 8)]))[1]).toEqual(['found cat@0', 'found cat@8', 'passed cat dog @0']);
  });
  it('moves the window by half of it', () => {
    const text = Array.from({ length: 24 }, (_, i) => `line ${i}`).join('\n');
    const at = (line: number) => ({ ...frame(text, 0), cursor: { line, ch: 0 } });
    expect(demoSteps([['<C-d>'], ['<C-d>'], ['<C-u>']], [at(0), at(6), at(12), at(6)]).map((s) => s.top)).toEqual([0, 6, 12, 6]);
  });
});

it('an operator on a selection is said with the command that selected', () => {
  const v = { mode: 'visual' as const };
  expect(demoCommands([['v'], ['e'], ['d']], [frame('a b', 0), frame('a b', 0, v), frame('a b', 0, v), frame(' b', 0)])).toEqual([['v'], ['e'], ['v']]);
});
