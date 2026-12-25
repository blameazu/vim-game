/**
 * Vim search patterns as JavaScript ones. codemirror-vim reads `/` and `:s` patterns as
 * JavaScript regexes, where `sum(` is an error; in Vim it simply finds "sum(".
 *
 * As in Vim's default ("magic") mode, ( ) { } | + ? are plain characters and get their special
 * meaning from a backslash; so do `\<` and `\>`. A `*` with nothing before it and a `[` that is
 * never closed are plain too.
 */
export function jsPattern(vim: string): string {
  return vim.replace(/\\\{[^}]*\}|\\.|\[\^?[^\]]+\]|[|(){}+?[]|^\^?\*/g, (m) => {
    if (m === '\\<') return '(?<!\\w)(?=\\w)';
    if (m === '\\>') return '(?<=\\w)(?!\\w)';
    if (m.startsWith('\\{')) return m.slice(1).replace('\\}', '}'); // a\{2,3} (or a\{2,3\}) is a count
    if (m[0] === '\\') return '|(){}+?'.includes(m[1]!) ? m[1]! : m;
    if (m.length > 1 && m[0] === '[') return m;
    return m.slice(0, -1) + '\\' + m.at(-1)!;
  });
}

/**
 * `:norm` types its keys as they are, so `<br>` is four letters and not a key by that name. When the
 * keys run out while typing, Vim leaves Insert mode as Esc does.
 */
const normKeys = (text: string): string =>
  text.replace(/^(.*?(?:\b|\d)norm(?:al)?!?\s+)(.*)$/, (_, head: string, typed: string) => head + typed.replace(/</g, '<lt>') + '<Esc>');

/**
 * The new text of `:s`, as codemirror-vim wants it: `&` and `\0` stand for the match, `\1` for its first group,
 * and `\&` and `$` are plain characters.
 */
const replacement = (text: string): string =>
  text.replace(/\\.|[&$]/g, (m) => {
    if (m === '&' || m === '\\0') return '$\\&';
    if (m === '$') return '$$';
    return /^\\[1-9]$/.test(m) ? '$' + m[1]! : m;
  });

/** Back to what the player typed, for the question of the c flag. */
export const typedReplacement = (text: string): string =>
  text.replace(/\$([\d&$])/g, (_, x: string) => (/\d/.test(x) ? '\\' + x : x));

/** The same for the pattern inside `:s/a/b/`, `:%s/a/b/`, `:'<,'>s/a/b/`, `:g/a/cmd` and `:v/a/cmd`. */
export function jsExCommand(text: string): string {
  const m = /^(\s*(?:(?:%|'<,'>|\d+,\d+)?s(?:ubstitute)?|(?:\d+,\d+)?(?:g(?:lobal)?!?|v(?:global)?))\/)((?:\\.|[^\\/])*)(\/?)(.*)$/.exec(text);
  if (!m) return normKeys(text);
  const [, head, pattern, slash, rest] = m as unknown as [string, string, string, string, string];
  // The command after :g or :v can hold a pattern of its own.
  if (/^\s*[\d,]*[gv]/.test(head)) return head + jsPattern(pattern) + slash + jsExCommand(rest);
  const [, into, flags] = /^((?:\\.|[^\\/])*)(.*)$/.exec(rest) as unknown as [string, string, string];
  return head + jsPattern(pattern) + slash + replacement(into) + flags;
}

/** What the `/` prompt looks for: the pattern ends at a `/` of its own (`/user/`). */
export function searchPattern(typed: string): string {
  return jsPattern(/^(?:\\.|[^\\/])*/.exec(typed)![0]);
}
