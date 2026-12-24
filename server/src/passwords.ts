/**
 * Passwords that guessing programs try first. A few wrong tries are allowed per name and address, so only the
 * very first guesses matter: a short list does the work of a long one.
 */
const COMMON = new Set(
  (
    'password passw0rd password1 password12 password123 password1234 iloveyou princess sunshine football baseball superman ' +
    'starwars trustno1 whatever computer internet michelle jennifer corvette welcome1 welcome123 letmein1 admin123 administrator ' +
    'qwertyui qwertyuiop qwerty12 qwerty123 qwerty1234 1q2w3e4r 1q2w3e4r5t 1qaz2wsx q1w2e3r4 zaq12wsx asdfghjk asdfghjkl zxcvbnm1 ' +
    'abcd1234 abc12345 a1234567 a12345678 aa123456 1234qwer 123456ab 11223344 12341234 12344321 123123123 123454321 147258369 987654321 ' +
    'woaini1314 5201314520 vimvimvim vim12345 changeme changeme123 default1 dragon123 monkey123 pokemon1'
  ).split(' '),
);

/** Steps of one from each character to the next: 12345678, 87654321, abcdefgh. */
function isRun(p: string): boolean {
  const step = p.charCodeAt(1) - p.charCodeAt(0);
  // 1234567890: the 0 comes after the 9 on a keyboard.
  const at = (i: number) => (step === 1 && p[i] === '0' && p[i - 1] === '9' ? p.charCodeAt(i - 1) + 1 : p.charCodeAt(i));
  return Math.abs(step) === 1 && [...p].every((_, i) => i === 0 || at(i) - p.charCodeAt(i - 1) === step);
}

/** Easy to guess: well known, one or two characters repeated, a run like 12345678, or the player's own name. */
export function isCommonPassword(password: string, username: string): boolean {
  const p = password.toLowerCase();
  return COMMON.has(p) || new Set(p).size <= 2 || isRun(p) || (p.startsWith(username) && /^\d{0,4}$/.test(p.slice(username.length)));
}
