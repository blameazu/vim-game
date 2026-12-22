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

/** The same for the pattern inside `:s/a/b/`, `:%s/a/b/`, `:g/a/cmd` and `:v/a/cmd`. */
export function jsExCommand(text: string): string {
  const m = /^(\s*(?:%?s(?:ubstitute)?|g(?:lobal)?!?|v(?:global)?)\/)((?:\\.|[^\\/])*)(\/?)(.*)$/.exec(text);
  if (!m) return text;
  const [, head, pattern, slash, rest] = m as unknown as [string, string, string, string, string];
  // The command after :g or :v can hold a pattern of its own.
  return head + jsPattern(pattern) + slash + (/^\s*[gv]/.test(head) ? jsExCommand(rest) : rest);
}

/** What the `/` prompt looks for: the pattern ends at a `/` of its own (`/user/`). */
export function searchPattern(typed: string): string {
  return jsPattern(/^(?:\\.|[^\\/])*/.exec(typed)![0]);
}
