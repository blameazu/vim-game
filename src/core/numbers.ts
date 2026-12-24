const PREFIXED = /^(0[xX])([0-9a-fA-F]+)|^(0[bB])([01]+)/;

/**
 * Ctrl-a and Ctrl-x as Vim does them (do_addsub in ops.c) with `nrformats=bin,hex`, what defaults.vim and Neovim
 * use: `09` is a decimal number and keeps its width. Null when there is no number at the cursor or after it.
 */
export function addToNumber(line: string, ch: number, add: number): { from: number; to: number; text: string } | null {
  const is = (i: number, set: RegExp) => set.test(line[i] ?? '');
  const DIGIT = /[0-9]/;
  const back = (from: number, set: RegExp) => {
    let i = from;
    while (i > 0 && is(i, set)) i--;
    return i;
  };
  const hexAt = (i: number) => i > 0 && is(i, /[xX]/) && line[i - 1] === '0' && is(i + 1, /[0-9a-fA-F]/);
  const binAt = (i: number) => i > 0 && is(i, /[bB]/) && line[i - 1] === '0' && is(i + 1, /[01]/);
  // Inside a 0x… or 0b… number: from its x or b. Vim looks for hexadecimal first.
  let at = back(back(ch, /[01]/), /[0-9a-fA-F]/);
  if (!hexAt(at)) at = back(ch, DIGIT);
  if (hexAt(at) || binAt(at)) at--;
  else {
    // Else the number under the cursor, or the next one.
    at = ch;
    while (at < line.length && !is(at, DIGIT)) at++;
    if (at >= line.length) return null;
    while (at > 0 && is(at - 1, DIGIT)) at--;
  }
  const based = PREFIXED.exec(line.slice(at));
  if (based) {
    const prefix = (based[1] ?? based[3])!;
    const digits = (based[2] ?? based[4])!;
    const value = BigInt.asUintN(64, BigInt(prefix.toLowerCase() + digits) + BigInt(add));
    let text = value.toString(based[1] ? 16 : 2).padStart(digits.length, '0');
    // The last letter says which case the number is in, the X when there is none.
    if (/[A-FX][^a-fA-F]*$/.test(based[0])) text = text.toUpperCase();
    return { from: at, to: at + based[0].length, text: prefix + text };
  }
  const digits = /^\d+/.exec(line.slice(at))![0];
  const negative = line[at - 1] === '-';
  const value = BigInt((negative ? '-' : '') + digits) + BigInt(add);
  const size = (value < 0n ? -value : value).toString();
  return { from: negative ? at - 1 : at, to: at + digits.length, text: (value < 0n ? '-' : '') + (digits[0] === '0' ? size.padStart(digits.length, '0') : size) };
}
