import { describe, expect, it } from 'vitest';
import { asCode, codeParts, codeSpans } from './codeText';

describe('code in a text', () => {
  it('stands between backticks', () => {
    expect(codeParts('press `ciw`, then `.`')).toEqual(['press ', 'ciw', ', then ', '.', '']);
    expect(codeParts('nothing')).toEqual(['nothing']);
  });
  it('can have a backtick in it', () => {
    expect(codeSpans('`` ci` ``, `j` and `` `npm start` ``.')).toEqual(['ci`', 'j', '`npm start`']);
    expect(codeSpans(`use ${asCode('i`')} or ${asCode('i"')}`)).toEqual(['i`', 'i"']);
  });
});
