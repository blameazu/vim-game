import { describe, expect, it } from 'vitest';
import { applyMotion, initialCursor } from './motions';
import { jsExCommand, jsPattern, searchPattern, typedReplacement } from './vimPattern';

describe('Vim patterns', () => {
  const find = (pattern: string, text: string) => new RegExp(jsPattern(pattern)).exec(text)?.[0] ?? null;

  it('takes ( ) { } + ? | as plain characters, special after a backslash', () => {
    expect(find('sum(', 'x = sum(a)')).toBe('sum(');
    expect(find('{ a+b? }', 'if { a+b? }')).toBe('{ a+b? }');
    expect(find('a|b', 'a a|b')).toBe('a|b');
    expect(find('\\(ab\\)\\+', 'xababy')).toBe('abab');
    expect(find('a\\{2}', 'a aaa')).toBe('aa');
    expect(find('cat\\|dog', 'a dog')).toBe('dog');
  });

  it('keeps . * [ ] ^ $ special, but not a * at the start or a [ that is never closed', () => {
    expect(find('a.*c', 'xabbc')).toBe('abbc');
    expect(find('[xy(]b', 'a(b')).toBe('(b');
    expect(find('* h', 'w * h')).toBe('* h');
    expect(find('arr[', 'arr[0]')).toBe('arr[');
    expect(find('\\[error\\]', '[error]')).toBe('[error]');
    expect(find('b$', 'ab b')).toBe('b');
  });

  it('knows word edges', () => {
    expect(new RegExp(jsPattern('\\<tot\\>')).exec('total tot')!.index).toBe(6);
  });

  it('changes only the pattern of :s and :g', () => {
    expect(jsExCommand('%s/sum(/tot(/g')).toBe('%s/sum\\(/tot(/g');
    expect(jsExCommand('g/log(/s/(a)/(b)/')).toBe('g/log\\(/s/\\(a\\)/(b)/');
    expect(jsExCommand('g/log(')).toBe('g/log\\(');
    expect(jsExCommand('wq')).toBe('wq');
    expect(jsExCommand('sort')).toBe('sort');
  });

  it('knows & and \\1 in the new text of :s, and takes $ as it is', () => {
    expect(jsExCommand('s/o/&&/g')).toBe('s/o/$\\&$\\&/g');
    expect(jsExCommand('%s/\\(a\\)/<\\1>/')).toBe('%s/(a)/<$1>/');
    expect(jsExCommand('s/a/\\&$1/')).toBe('s/a/\\&$$1/');
    expect(typedReplacement('$&s $1 $$1')).toBe('&s \\1 $1');
  });

  it('ends a search at a slash of its own', () => {
    expect(searchPattern('user/')).toBe('user');
    expect(searchPattern('a\\/b')).toBe('a\\/b');
  });

  it('is what the motion model searches for', () => {
    const lines = ['let a = 1;', 'log(sum(a));', 'let b = a + 1;'];
    const at = (pattern: string) => {
      const s = applyMotion(lines, initialCursor({ line: 0, ch: 0 }), { motion: '/', pattern });
      return `${s.line}:${s.ch}`;
    };
    expect(at('sum(')).toBe('1:4');
    expect(at('a + 1')).toBe('2:8');
    expect(at('sum/')).toBe('1:4');
    // A broken pattern goes nowhere.
    expect(at('\\(')).toBe('0:0');
  });
});
