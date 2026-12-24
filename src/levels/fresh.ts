import type { Level, Pos } from '../core/types';
import { L, at, end, keys, known } from './helpers';
import { freshId } from '../core/fresh';
import { LEVELS } from '.';

/**
 * A second text for reviews. A level that teaches a command is known by heart after two reviews: the player
 * remembers the text, not the command. From then on the review shows a text they have not seen in the path,
 * whose story says what is wrong and not which command it takes. Keyed by the level that teaches the command.
 */
interface Fresh {
  title: string;
  story: string;
  text: string[];
  /** The first letter when missing. */
  start?: (text: string[]) => Pos;
  /** What to make of it, or else the places to visit. */
  target?: string[];
  goals?: (text: string[]) => Pos[];
  rec: string;
  reason: string;
  hints: [string, string];
  /** Allow what the teaching level allows, where a later command would be as short. Otherwise everything learned so far. */
  likeTaught?: true;
  /** Commands that would do the same in as few keys. */
  without?: string[];
  clipboard?: string;
  /** Places the solver can't search to the end. */
  unproven?: true;
}

const TEXTS: Readonly<Record<string, Fresh>> = {
  'move-caret': {
    title: 'Two shopping lines',
    story: 'From the end of the first line, go to its dash. Then look at the end of the second line, and go to its dash.',
    text: ['      - Oat milk, two cartons', '    - Bread, sliced, white'],
    start: (T) => (end(T, 0)),
    goals: (T) => [at(T, 0, '-'), end(T, 1), at(T, 1, '-')],
    rec: '^j$^',
    reason: 'The dash is the first thing on the line that is not a space. ^ goes there from anywhere, however far the line is indented.',
    hints: ['Both dashes come right after the spaces at the start of the line.', '`^`, then `j$`, then `^` again.'],
  },
  'till-t': {
    title: 'Inside the round brackets',
    story: 'Go to the last letter before the closing bracket. Then to the first letter after the opening one.',
    text: ['see (eels were seen here), then leave'],
    start: () => ({ line: 0, ch: 0 }),
    goals: (T) => [at(T, 0, ')', 0, -1), at(T, 0, '(', 0, 1)],
    rec: 't)T(',
    reason: 'The letter itself is there many times, but the bracket only once. So aim at the bracket and stop beside it.',
    hints: ['There are many e here. Is there something that stands there only once?', '`t)`, then `T(`.'],
  },
  'append-a': {
    title: 'Two letters short',
    story: 'One cat, so it sleeps. And the sentence has no full stop yet.',
    text: ['The cat sleep in the box'],
    target: ['The cat sleeps in the box.'],
    rec: 'fpas<Esc>A.<Esc>',
    reason: 'a types after the letter you are on, here the p. A types at the end of the line, wherever you are.',
    hints: ['The s comes right after the p, and the full stop at the very end.', '`fp`, `a`, type `s`, Esc. Then `A`, type `.`, Esc.'],
  },
  'open-o': {
    title: 'A line above and a line below',
    story: 'The recipe has no name yet: it is Bread. And between the two steps the dough has to rest.',
    text: ['1. Mix it', '3. Bake it'],
    target: ['Bread', '1. Mix it', '2. Rest it', '3. Bake it'],
    rec: 'OBread<Esc>jo2.<Space>Rest<Space>it<Esc>',
    reason: 'Both keys make the line and start typing at once: O above the cursor, o below it.',
    hints: ['Both new lines are whole lines. You do not have to go to the end of a line and press Enter.', '`O` for the name and Esc. Then `j` and `o` for step 2.'],
  },
  'obj-word': {
    title: 'The wrong word and one too many',
    story: 'Say Come back right. instead, and nothing about now.',
    text: ['Come home right now.'],
    start: (T) => (at(T, 0, 'm', 1)),
    target: ['Come back right.'],
    rec: 'ciwback<Esc>fodaw',
    reason: 'iw is only the word, for putting another one in its place. aw takes the space too, so nothing is left over.',
    hints: ['You are in the middle of the first word. You do not have to go to its start.', '`ciw`, type `back`, Esc. Then go to now and press `daw`.'],
  },
  'obj-paren': {
    title: 'What goes into the call',
    story: 'The sum now takes a single list, prices. And the second call takes nothing at all.',
    text: ['total = sum(apples, pears)', 'print(total, 2)'],
    target: ['total = sum(prices)', 'print()'],
    rec: 'ci(prices<Esc>jdi(',
    reason: 'Everything between the brackets is one thing for i(, however much is in it.',
    hints: ['Take everything between the brackets at once, and leave the brackets.', '`ci(`, type `prices`, Esc. Then `j` and `di(`.'],
  },
  'line-D-C': {
    title: 'Say less',
    story: 'The color is just red, and the size is just large.',
    text: ['color = red, blue or green', 'size = 12 to 14 inches'],
    target: ['color = red', 'size = large'],
    rec: 'f,DjF1Clarge<Esc>',
    reason: 'In both lines everything from one place to the end goes away. D stops there, C lets you type something new.',
    hints: ['Go to where the wrong part starts. From there, the whole rest of the line goes.', '`f,` and `D`. Then `jF1` and `C`, type `large`, Esc.'],
  },
  'line-J': {
    title: 'A short list on three lines',
    story: 'This list is short enough for a single line.',
    text: ['const colors = ["red",', '  "green",', '  "blue"];'],
    target: ['const colors = ["red", "green", "blue"];'],
    rec: 'JJ',
    reason: 'Each J brings the next line up and turns the indent into one space.',
    hints: ['You stay on the first line. The next lines come up to you.', '`J` twice.'],
  },
  'line-tilde': {
    title: 'Caps Lock was on',
    story: 'Every letter up to the last name has the wrong case: My name is Ada is what it should say.',
    text: ['mY NAME IS ada'],
    target: ['My name is Ada'],
    rec: '12~',
    reason: '~ turns a letter around and goes on to the next one, so a number does a whole stretch.',
    hints: ['No letter has to be typed again. Each one only has the wrong case.', 'There are 12 letters and spaces up to the a: `12~`.'],
  },
  'sub-all': {
    title: 'Another kind of box',
    story: 'The page should use div instead of p, everywhere.',
    text: ['<p>Hello</p>', '<p>Two for one</p>', '<p>See you</p>', '<b>The end</b>'],
    target: ['<div>Hello</div>', '<div>Two for one</div>', '<div>See you</div>', '<b>The end</b>'],
    rec: ':%s/p/div/g<CR>',
    reason: 'Six places on three lines. % means every line, and g means every match on a line, so one command does them all.',
    hints: ['Six places need the same change. One replacement can cover the whole file.', '`:%s/p/div/g` and Enter.'],
  },
  'inner-brackets': {
    title: 'Start with nothing',
    story: 'Both should be empty at first: the list and the size.',
    text: ['let size = { width: 4 };', 'let list = [old, older, oldest];'],
    start: (T) => (at(T, 1, 'older')),
    target: ['let size = {};', 'let list = [];'],
    rec: 'di[kdi{',
    reason: 'You are inside already, so there is no bracket to look for. i[ and i{ know where they are.',
    hints: ['The brackets stay, and all that is between them goes. You are standing inside one of the pairs.', '`di[`, then `k` and `di{`.'],
  },
  'shift-lines': {
    title: 'Three things on the menu',
    story: 'The three dishes should all start two spaces in.',
    text: ['menu:', 'cake', '  bread', '    soup'],
    target: ['menu:', '  cake', '  bread', '  soup'],
    rec: 'j>>G<<',
    reason: 'One step of indent, whole line, from anywhere on it: << to the left, >> to the right.',
    hints: ['Soup is one step too far right, and cake one step too far left.', '`j` and `>>`. Then `G` and `<<`.'],
  },
  'shift-motion': {
    title: 'Under the right name',
    story: 'Everything under fruit and under bread should start one step further in than the name.',
    text: ['shop:', '  fruit:', '      apple', '      pear', '      plum', '  bread:', '  white', '  rye'],
    target: ['shop:', '  fruit:', '    apple', '    pear', '    plum', '  bread:', '    white', '    rye'],
    rec: 'jj<2jG>k',
    reason: '< and > are verbs like d: <2j takes this line and the two below, and >k this one and the one above.',
    hints: ['Three lines go one step to the left, and two go one step to the right. Each group is one command.', '`jj`, `<2j`. Then `G` and `>k`.'],
  },
  'case-word': {
    title: 'A constant and a variable',
    story: 'In this project a constant is all capitals, and a variable is all small letters.',
    text: ['const Max_Speed_Limit = 90;', 'let   My_Speed_Limit = 30;'],
    target: ['const MAX_SPEED_LIMIT = 90;', 'let   my_speed_limit = 30;'],
    rec: 'wgUwjguw',
    reason: 'Some letters are right already. gU and gu do not turn them around, they make every letter the same.',
    hints: ['The first name becomes all capitals, the second all small. Both are one word.', '`w`, `gUw`. Then `j` and `guw`.'],
  },
  'case-line': {
    title: 'A quiet line and a loud line',
    story: 'The first line should be all small letters, and the last all capitals.',
    text: ['ThIs LiNe WhIsPeRs', 'This one is Fine', 'This Line Shouts'],
    target: ['this line whispers', 'This one is Fine', 'THIS LINE SHOUTS'],
    rec: 'guuGgUU',
    reason: 'Press the last letter of the verb twice and it takes the whole line, as in dd.',
    hints: ['Two whole lines, and you can stay at the start of them.', '`guu`, then `G` and `gUU`.'],
    without: ['v', 'V'],
  },
  'mark-delete': {
    title: 'From the end to the start',
    story: 'Delete the old part, with the lines that say where it starts and ends. You are at its end.',
    text: ['Keep this line.', '--- old ---', 'one', '', 'two', '', 'three', '--- end ---', 'Keep this too.'],
    start: () => ({ line: 7, ch: 0 }),
    target: ['Keep this line.', 'Keep this too.'],
    rec: 'maggjd\'a',
    reason: 'You leave a mark, go to the other end, and delete back to it. Nothing has to be counted, up or down.',
    hints: ['Leave a mark where you are, then go to the first old line.', '`ma`, then `gg` and `j`. Then `d\'a`.'],
    likeTaught: true,
  },
  'register-zero': {
    title: 'Everything in Oslo',
    story: 'All three meetings are in Oslo now. Copy the name once.',
    text: ['Mon: Oslo', 'Tue: Rome', 'Wed: Lima'],
    start: (T) => (at(T, 0, 'O')),
    target: ['Mon: Oslo', 'Tue: Oslo', 'Wed: Oslo'],
    rec: 'yiwjviwpjviw"0p',
    reason: 'Pasting over Rome puts Rome into the normal register. Register 0 still has what you copied.',
    hints: ['After the first paste, the last thing that went away is Rome. Where is your copy still kept?', '`yiw`, `jviwp`, then `jviw` and `"0p`.'],
    likeTaught: true,
    without: ['P'],
  },
  'global-delete': {
    title: 'No comments, please',
    story: 'Drop every line with a #. Only the settings stay.',
    text: ['# colors', 'red = 1', '# sizes', 'small = 2', '# fonts', 'serif = 3', '# old names', 'sans = 4', '# end'],
    target: ['red = 1', 'small = 2', 'serif = 3', 'sans = 4'],
    rec: ':g/#/d<CR>',
    reason: 'You say what the lines have in common, and :g finds them all, in 9 lines or in 900.',
    hints: ['Do not go to the lines. Say what they have in common.', '`:g/#/d` and Enter.'],
  },
  'quick-cc': {
    title: 'The same start, other lines',
    story: 'Line 2 works out n = w*h, and line 3 calls show(n). Nothing of the old lines stays but their indent.',
    text: ['def area(w, h):', '    print("hi")', '    pass  # for now'],
    target: ['def area(w, h):', '    n = w*h', '    show(n)'],
    rec: 'jSn<Space>=<Space>w*h<Esc>jSshow(n)<Esc>',
    reason: 'S clears the line and lets you type, and the indent stays. cc does the same in two keys.',
    hints: ['Two whole lines get new text. The cursor can be anywhere on the line.', '`j` and `S`, type the line, Esc. Then the same for the next one.'],
  },
  'search-back': {
    title: 'Eva is here today',
    story: 'Eva works today, not Ida. Only the owner in the first line is still Ida Berg. You are in the middle of the page.',
    text: ['Ida Berg owns the shop.', 'At eight Ida opens the door.', 'Ben brings the bread.', 'At nine Ida makes tea.', 'Then it is quiet.', 'At six Ida counts the money.', 'The shop closes.'],
    start: () => ({ line: 2, ch: 0 }),
    target: ['Ida Berg owns the shop.', 'At eight Eva opens the door.', 'Ben brings the bread.', 'At nine Eva makes tea.', 'Then it is quiet.', 'At six Eva counts the money.', 'The shop closes.'],
    rec: '?ida<CR>cwEva<Esc>N.N.',
    reason: 'One name is above you and two are below. ? starts with the one above, and N turns around for the others.',
    hints: ['One is above you and two are below. Start with the one above, then turn around.', '`?ida` and Enter, `cw`, type `Eva`, Esc. Then `N.` twice.'],
    likeTaught: true,
  },
  'obj-around': {
    title: 'A shorter greeting',
    story: 'Say hi, and not how.',
    text: ['say \'good morning\' "quietly" today'],
    target: ['say \'hi\' today'],
    rec: 'ci\'hi<Esc>da"',
    reason: 'i\' is the text between the quotes, for typing something else. a" takes the quotes and the space as well.',
    hints: ['Between the first quotes the text changes. The second one goes away, with its quotes.', '`ci\'`, type `hi`, Esc. Then `da"`.'],
  },
  'obj-ap': {
    title: 'Open again',
    story: 'The shop is open again, so the middle part of the letter is not needed. Leave no double empty line.',
    text: ['Dear Ann,', '', 'The shop is closed', 'on Monday, because', 'of the rain.', '', 'See you soon!'],
    start: (T) => (at(T, 3, 'Monday')),
    target: ['Dear Ann,', '', 'See you soon!'],
    rec: 'dap',
    reason: 'ap is the paragraph with the empty line after it, from anywhere inside.',
    hints: ['You are in the middle of the part that goes. It ends at an empty line.', '`dap`.'],
  },
  'obj-angle': {
    title: 'Other types',
    story: 'ids is a list of Id, and names a set of Name.',
    text: ['const ids: List<Number, 4> = load();', 'const names: Set<Key, Old> = open();'],
    target: ['const ids: List<Id> = load();', 'const names: Set<Name> = open();'],
    rec: 'f<ci<Id<Esc>jci<Name<Esc>',
    reason: 'i< is everything between < and >, commas and spaces too.',
    hints: ['All that stands between < and > changes, whatever it is.', '`f<`, `ci<`, type `Id`, Esc. Then `j` and `ci<` again.'],
  },
  'ex-norm': {
    title: 'From dashes to sentences',
    story: 'Every line loses its dash and gets a full stop.',
    text: ['-Wash the car', '-Feed the cat', '-Call the bank', '-Water the plants', '-Pay the rent', '-Fix the lamp', '-Sell the bike', '-Mail the card'],
    target: ['Wash the car.', 'Feed the cat.', 'Call the bank.', 'Water the plants.', 'Pay the rent.', 'Fix the lamp.', 'Sell the bike.', 'Mail the card.'],
    rec: ':%norm<Space>xA.<CR>',
    reason: 'You know the keys for one line: x, then A and the full stop. :%norm presses them on every line, from the start of the line.',
    hints: ['What would you press on one line? Let Vim press it on all of them.', '`:%norm xA.` and Enter.'],
  },
  'ex-sort': {
    title: 'Who is coming?',
    story: 'Put the guests in order from a to z.',
    text: ['zoe', 'ben', 'mia', 'ana', 'tom', 'eva', 'dan'],
    target: ['ana', 'ben', 'dan', 'eva', 'mia', 'tom', 'zoe'],
    rec: ':sort<CR>',
    reason: 'Moving lines one by one is slow and easy to get wrong. :sort puts them all in order.',
    hints: ['No line has to be moved by hand.', '`:sort` and Enter.'],
  },
  'tool-x-s': {
    title: 'A space and a number',
    story: 'There should be no space before the comma. And the room is 12, not 4.',
    text: ['Hello , Ana!', 'Room 4 is ours.'],
    target: ['Hello, Ana!', 'Room 12 is ours.'],
    rec: 'wXjs12<Esc>',
    reason: 'X deletes the letter before the cursor, so you can stand on the comma. s takes one letter out and lets you type as many as you like.',
    hints: ['Go to the comma: the letter to delete is just before it. The room number is one letter that becomes two.', '`w` and `X`. Then `j` and `s`, type `12`, Esc.'],
  },
  'tool-g-tilde': {
    title: 'Upside down',
    story: 'In the first line every letter has the wrong case, in the second only the long word.',
    text: ['wE sHIP', 'iNTERNATIONALLY known'],
    target: ['We Ship', 'Internationally known'],
    rec: 'g~~jg~w',
    reason: 'g~ is a verb: g~~ is the whole line and g~w the next word. You do not have to count the letters.',
    hints: ['A whole line, and then one word. No letter has to be typed again.', '`g~~`, then `j` and `g~w`.'],
    likeTaught: true,
  },
  'ctrl-number': {
    title: 'One more coin, less time',
    story: 'You picked up one more coin, and it took 15 seconds. Change both numbers.',
    text: ['coins = 199', 'seconds = 100'],
    target: ['coins = 200', 'seconds = 85'],
    rec: '<C-a>j15<C-x>',
    reason: 'Vim does the sum and finds the number on the line. You only say how much.',
    hints: ['One more, and 15 less. You do not have to work out the new numbers or type them.', '`<C-a>`, then `j` and `15<C-x>`.'],
  },
  'again-at-colon': {
    title: 'New things for the house',
    story: 'The things in the house are new now. The lines that say Keep stay as they are.',
    text: ['old hat, old coat, old bag', 'Keep: old songs, old wine', 'old cup, old fork, old pan', 'Keep: old trees, old paths', 'old bed, old lamp, old desk'],
    target: ['new hat, new coat, new bag', 'Keep: old songs, old wine', 'new cup, new fork, new pan', 'Keep: old trees, old paths', 'new bed, new lamp, new desk'],
    rec: ':s/old/new/g<CR>jj@:jj@@',
    reason: 'You type the replacement once. @: runs the last : command again on the line you are on, and @@ repeats that.',
    hints: ['Three lines need the same replacement. Type it once, then run it again on the others.', '`:s/old/new/g` and Enter. Then `jj@:` and `jj@@`.'],
    likeTaught: true,
  },
  'jump-forward': {
    title: 'Question and answer',
    story: 'Line 1 says where the answer is. Go there, return to the question, and then go to the answer once more.',
    text: ['How long do eggs boil? See line 9.', '', 'Tea: 3 minutes', 'Rice: 12 minutes', 'Pasta: 9 minutes', 'Beans: 40 minutes', 'Corn: 5 minutes', '', 'Eggs: 7 minutes', 'Potatoes: 20 minutes'],
    goals: (T) => [at(T, 8, 'Eggs'), { line: 0, ch: 0 }, at(T, 8, 'Eggs')],
    rec: '9G<C-o><C-i>',
    reason: 'Going to a line is a jump, and Vim remembers both ends. Ctrl-o goes back and Ctrl-i forward again, without the number.',
    hints: ['Use the line number once. After that, Vim still knows both places.', '`9G`, `<C-o>`, `<C-i>`.'],
    unproven: true,
  },
  'insert-wrap': {
    title: 'Make it a link',
    story: 'In a README, a link is written as [text](place). Here the text and the place are the same word.',
    text: ['See Installation first.'],
    target: ['See [Installation](Installation) first.'],
    rec: 'wcw[<C-r>"](<C-r>")<Esc>',
    reason: 'c takes the word away and keeps it, so Ctrl-r " can type it for you, as often as you need.',
    hints: ['Take the word out, then type what goes around it. The word itself you do not have to type.', '`w`, `cw`, type `[`, then `<C-r>"`, `](`, `<C-r>"` again and `)`. Esc at the end.'],
  },
  'replace-ask': {
    title: 'Coffee for some',
    story: 'Ana, Cleo and Eva would like coffee. The green tea and the tea pot stay.',
    text: ['tea for Ana', 'green tea for Ben', 'tea for Cleo', 'a tea pot for Dan', 'tea for Eva'],
    target: ['coffee for Ana', 'green tea for Ben', 'coffee for Cleo', 'a tea pot for Dan', 'coffee for Eva'],
    rec: ':%s/tea/coffee/c<CR>ynyny',
    reason: 'With c, Vim stops at each match and asks. You decide by looking, and need no clever pattern.',
    hints: ['One replacement for the whole file, but Vim should ask you each time.', '`:%s/tea/coffee/c`, Enter, then `y` or `n` for each.'],
    likeTaught: true,
  },
  'select-sort': {
    title: 'Only the names',
    story: 'Put the five names in order. The first line and the last one stay where they are.',
    text: ['Team', 'zoe', 'ben', 'eva', 'ana', 'dan', 'Thanks!'],
    target: ['Team', 'ana', 'ben', 'dan', 'eva', 'zoe', 'Thanks!'],
    rec: 'jV4j:sort<CR>',
    reason: 'Without a selection, :sort would move Team and Thanks! too. With one, it stays inside.',
    hints: ['Say first which lines are meant, then put them in order.', '`jV4j`, `:`, then `sort` and Enter.'],
  },
  'indent-line': {
    title: 'One line went astray',
    story: 'One line of this function is much too far to the right.',
    text: ['function add(a, b) {', '  const sum = a + b;', '            return sum;', '}'],
    start: (T) => (at(T, 2, 'sum')),
    target: ['function add(a, b) {', '  const sum = a + b;', '  return sum;', '}'],
    rec: '==',
    reason: '== works out where the line belongs from the code around it. You do not count spaces or steps.',
    hints: ['You do not have to count how far. Vim can see where the line belongs.', '`==`, from anywhere on the line.'],
  },
  'clip-typing': {
    title: 'Where is my parcel?',
    story: 'The number is in the clipboard. The line should say: Parcel 7431-XK-20, on its way.',
    text: ['Parcel'],
    target: ['Parcel 7431-XK-20, on its way.'],
    rec: 'A<Space><C-r>+,<Space>on<Space>its<Space>way.<Esc>',
    reason: 'Type, paste and go on typing, all in Insert mode. The number is right for sure.',
    hints: ['You are typing anyway. The number can come from the clipboard without leaving Insert mode.', '`A`, a space, then `<C-r>+`. Type the rest and press Esc.'],
    clipboard: '7431-XK-20',
  },
  'select-again': {
    title: 'Two changes to the same lines',
    story: 'In the three prices, a comma becomes a full stop and EUR becomes USD. The last line stays.',
    text: ['tea 1,50 EUR', 'cake 3,20 EUR', 'soup 4,80 EUR', 'Yesterday: 9,50 EUR'],
    target: ['tea 1.50 USD', 'cake 3.20 USD', 'soup 4.80 USD', 'Yesterday: 9,50 EUR'],
    rec: 'Vjj:s/,/.<CR>gv:s/EUR/USD<CR>',
    reason: 'The second change is for the same lines, and gv selects them again.',
    hints: ['Two replacements in the same three lines. The second time, you do not have to select them by hand.', '`Vjj`, `:`, `s/,/.` and Enter. Then `gv`, `:`, `s/EUR/USD` and Enter.'],
    likeTaught: true,
  },
};

function build(teaching: string, f: Fresh): Level {
  const index = LEVELS.findIndex((l) => l.id === teaching);
  const level = LEVELS[index]!;
  // On a level that is only moving, what changes text stays out, as on the path.
  const before = LEVELS.slice(0, index + 1).filter((l) => !f.goals || l.kind === 'move');
  const allowed = f.likeTaught ? level.allowed : [...new Set(before.flatMap((l) => l.allowed))];
  const shared = {
    id: freshId(teaching),
    version: 1,
    chapter: level.chapter,
    title: L(f.title),
    intro: [L(f.story)],
    newCommands: [],
    text: f.text,
    start: f.start?.(f.text) ?? { line: 0, ch: 0 },
    allowed: allowed.filter((c) => !f.without?.includes(c)),
    recommended: { keys: keys(f.rec), reason: L(f.reason) },
    best: { ...known(f.rec), proven: f.goals !== undefined && !f.unproven },
    hints: [L(f.hints[0]), L(f.hints[1])] as Level['hints'],
  };
  return f.goals
    ? { ...shared, kind: 'move', goals: f.goals(f.text) }
    : { ...shared, kind: 'edit', target: f.target!, ...(f.clipboard === undefined ? {} : { clipboard: f.clipboard }) };
}

export const FRESH: readonly Level[] = Object.entries(TEXTS).map(([teaching, f]) => build(teaching, f));
