import { describe, expect, it } from 'vitest';
import { addToNumber } from './numbers';

/** What Vim 9.1 gives with `nrformats=bin,hex`; 18,000 random lines were compared with it (stage 85). */
describe('Ctrl-a and Ctrl-x', () => {
  const after = (line: string, ch: number, add: number) => {
    const r = addToNumber(line, ch, add);
    return r && [line.slice(0, r.from) + r.text + line.slice(r.to), r.from + r.text.length - 1];
  };
  it.each([
    ['09:01 DEBUG', 0, 1, '10:01 DEBUG', 1],
    ['08', 1, -1, '07', 1],
    ['007', 0, 1, '008', 2],
    ['099', 0, 1, '100', 2],
    ['000', 1, -5, '-005', 3],
    ['x-9 y', 0, 1, 'x-8 y', 2],
    ['-1', 1, 2, '1', 0],
    ['a 5 b 9', 3, 10, 'a 5 b 19', 7],
    ['0x0F', 3, 1, '0x10', 3],
    ['0xff', 0, 1, '0x100', 4],
    ['#0b101', 5, 1, '#0b110', 5],
    ['0b12', 3, -2, '0b11111111111111111111111111111111111111111111111111111111111111112', 65],
    ['0b700b790b0000', 8, -5, '0b700b785b0000', 8],
  ])('%s at %i, %i', (line, ch, add, text, at) => expect(after(line, ch, add)).toEqual([text, at]));
  it('does nothing without a number ahead', () => expect(after('12 abc', 3, 1)).toBeNull());
});
