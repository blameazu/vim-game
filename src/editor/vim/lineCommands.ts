import { BY_NUMBER, BY_NUMBER_ASKING, exName } from '../../core/commands';
import { lineCommand, lineOf, linesOf, placeLines, type LineCommand, type Lines, type Placed } from '../../core/lineCommand';
import { jsExCommand, jsPattern } from '../../core/vimPattern';
import { Pos, V } from './shared';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** The name codemirror-vim knows them by. `@:` runs the last `:` command by its text, so it has to find its way back here. */
const NAME = 'linesByNumber';

/** `:g/word/m0` and `:g/word/t.`: codemirror-vim has neither :t nor :m. It also stopped `:g/word/s/a/b/` at the first line without an a. */
const EACH = /^(\/(?:\\.|[^\\/])*\/)(.*)$/;
const SUBSTITUTE = /^\/((?:\\.|[^\\/])*)/;
function eachOf(text: string): { every: LineCommand; pattern: string; each: LineCommand } | null {
  const every = lineCommand(text) ?? lineCommand(`%${text.trim()}`);
  if (!every || !['g', 'g!', 'v'].includes(every.verb)) return null;
  const [, pattern, command] = EACH.exec(every.rest) ?? [];
  // Without lines of its own it runs on each line that was found.
  const each = command ? lineCommand(command) ?? lineCommand(`.${command}`) : null;
  return pattern && each && (each.range === '' || (each.range === '.' && each.verb === 's')) && (each.verb === 't' || each.verb === 'm' || (each.verb === 's' && exName(command!) === ':s')) ? { every, pattern: pattern.slice(1, -1), each } : null;
}

/** What to hand to codemirror-vim for a `:` command that it has to run through this file, or null. */
export function byNumber(text: string): string | null {
  const name = exName(text);
  return name === BY_NUMBER || name === BY_NUMBER_ASKING || eachOf(text) ? `${NAME} ${text.trim()}` : null;
}

const say = (cm: any, message: string) => {
  const box = document.createElement('div');
  box.className = 'cm-vim-message';
  box.textContent = message;
  cm.openNotification(box, { bottom: true, duration: 5000 });
};

const landOn = (cm: any, line: number) => {
  // The column j and k remember is the one landed on.
  cm.state.vim.lastMotion = null;
  cm.setCursor(new Pos(line, Math.max(0, (cm.getLine(line) as string).search(/\S/))));
};

const put = (cm: any, before: readonly string[], after: Placed) => {
  // Only the lines that differ, so that marks elsewhere stay where they are.
  let top = 0;
  while (top < before.length && before[top] === after.text[top]) top++;
  if (top < before.length || top < after.text.length) {
    let end = 0;
    while (end < before.length - top && end < after.text.length - top && before[before.length - 1 - end] === after.text[after.text.length - 1 - end]) end++;
    const [old, now] = [before.slice(top, before.length - end), after.text.slice(top, after.text.length - end)];
    if (old.length > 0 && now.length > 0) cm.replaceRange(now.join('\n'), new Pos(top, 0), new Pos(top + old.length - 1, old.at(-1)!.length));
    else if (now.length > 0 && top < before.length) cm.replaceRange(now.join('\n') + '\n', new Pos(top, 0), new Pos(top, 0));
    else if (now.length > 0) cm.replaceRange('\n' + now.join('\n'), new Pos(top - 1, before[top - 1]!.length), new Pos(top - 1, before[top - 1]!.length));
  }
  landOn(cm, after.cursor);
};

function matching(text: readonly string[], pattern: string, wanted: boolean, lines: Lines): number[] {
  const query = new RegExp(jsPattern(pattern), /[A-Z]/.test(pattern) ? '' : 'i');
  return text.flatMap((l, i) => (i >= lines.from && i <= lines.to && query.test(l) === wanted ? [i] : []));
}

/** Each matching line, as it was before the first one moved, goes through :t or :m on its own. */
function putEach(cm: any, text: string[], lines: Lines, { every, pattern, each }: NonNullable<ReturnType<typeof eachOf>>, selected: Lines): void {
  let ids = text.map((_, i) => i);
  let now: Placed = { text, cursor: cm.getCursor().line };
  const found = matching(text, pattern, every.verb === 'g', lines);
  if (found.length === 0) return say(cm, `E486: Pattern not found: ${pattern}`);
  if (each.verb === 's') {
    const wanted = SUBSTITUTE.exec(each.rest)?.[1];
    const query = new RegExp(jsPattern(wanted ?? ''), /[A-Z]/.test(wanted ?? '') ? '' : 'i');
    const change = wanted ? found.filter((i) => query.test(text[i]!)) : found;
    // From the bottom up, or a new line in the replacement would push the rest down.
    for (const i of [...change].reverse()) V.handleEx(cm, jsExCommand(`${i + 1},${i + 1}s${each.rest}`));
    const last = found.at(-1)! + cm.lineCount() - text.length;
    // Where :s found nothing on its last line, the cursor is still at the start of it.
    if (change.includes(found.at(-1)!)) landOn(cm, last);
    else cm.setCursor(new Pos(last, 0));
    return change.length > 0 ? undefined : say(cm, `E486: Pattern not found: ${wanted}`);
  }
  for (const id of found) {
    const at = ids.indexOf(id);
    const [verb, below] = [each.verb as 't' | 'm', lineOf(each.rest, at, now.text.length, selected)];
    const next = placeLines(now.text, verb, { from: at, to: at }, below);
    if (!next) return say(cm, 'E16: Invalid range');
    // Follow the lines by their numbers in the old text; a copy has none.
    const moved = placeLines(ids.map(String), verb, { from: at, to: at }, below)!;
    ids = moved.text.map(Number);
    if (verb === 't') ids[moved.cursor] = -1;
    now = next;
  }
  put(cm, text, now);
}

/** `:g` with d ends where the last line was that it deleted. codemirror-vim stayed where it was typed. */
export function landAfterEach(cm: any, text: string, before: readonly string[], lines: Lines = { from: 0, to: before.length - 1 }): void {
  const [, not, pattern, command] = /(?:^|\W)[gv]\w*(!?)\/((?:\\.|[^\\/])*)\/(d)\b/.exec(text) ?? [];
  if (!command) return;
  const found = matching(before, pattern!, !not && !/^\W*v/.test(text.replace(/\d/g, '')), lines);
  if (found.length === 0) return;
  landOn(cm, Math.min(found.at(-1)! - (found.length - 1), cm.lastLine()));
}

function run(cm: any, text: string): void {
  const command = lineCommand(text);
  const each = eachOf(text);
  const { range, verb, rest } = command ?? each!.every;
  const buffer: string[] = cm.getValue().split('\n');
  const { line } = cm.getCursor();
  const last = cm.state.vim.lastSelection;
  const marks = [last?.anchorMark, last?.headMark].map((m) => m?.find()?.line as number | undefined);
  if (range.includes("'") && marks.some((m) => m === undefined)) return say(cm, 'E20: Mark not set');
  const selected: Lines = { from: Math.min(marks[0] ?? 0, marks[1] ?? 0), to: Math.max(marks[0] ?? 0, marks[1] ?? 0) };
  if (verb === '') {
    // Only going there: past the end is the last line.
    const to = range === '%' ? buffer.length : lineOf(range.split(',').at(-1)!, line, buffer.length, selected);
    return landOn(cm, Math.max(0, Math.min(to, buffer.length) - 1));
  }
  const lines = linesOf(range, line, buffer.length, selected);
  if (!lines) return say(cm, 'E16: Invalid range');
  if (each) return putEach(cm, buffer, lines, each, selected);
  if (verb === 't' || verb === 'm') {
    const placed = placeLines(buffer, verb, lines, lineOf(rest, line, buffer.length, selected));
    return placed ? put(cm, buffer, placed) : say(cm, verb === 'm' ? 'E134: Cannot move a range of lines into itself' : 'E16: Invalid range');
  }
  // One line is sorted already. codemirror-vim takes it for the whole file.
  if (verb === 'sort' && lines.from === lines.to) return;
  const all = ['g', 'g!', 'v'].includes(verb);
  let ex = `${lines.from + 1},${lines.to + 1}${verb}${rest}`;
  if (all && lines.to === 0) {
    // codemirror-vim takes "the first line only" for the whole file too.
    const [, pattern, then] = EACH.exec(rest) ?? [];
    if (!pattern || matching(buffer, pattern.slice(1, -1), verb === 'g', lines).length === 0) return say(cm, 'E486: Pattern not found');
    ex = `1,1${then}`;
  }
  V.handleEx(cm, jsExCommand(ex));
  if (verb === 's' && exName(text) === BY_NUMBER && cm.getValue() !== buffer.join('\n')) landOn(cm, cm.getCursor().line);
  if (all) landAfterEach(cm, `${verb}${rest}`, buffer, lines);
  if (verb === 'd') landOn(cm, Math.min(lines.from, cm.lastLine()));
  if (verb === 'sort') landOn(cm, lines.from);
}

export function patchLineCommands(): void {
  V.defineEx(NAME, NAME, (cm: any, params: any) => {
    const text = (params.argString as string).trim();
    run(cm, text);
    // Another `:` command may have run inside this one.
    V.getRegisterController().getRegister(':').setText(`${NAME} ${text}`);
  });
}
