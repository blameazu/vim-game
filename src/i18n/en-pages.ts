import type { CoachTip, WhyCode } from '../core/coach';
import type { Deed, KeyAdvice, Needs, NotFound } from '../core/keyAdvice';
import { COMMAND_LINE, k, keyName, keysText, name, plural } from './en';

const DEEDS: Record<Deed, string> = {
  undo: 'undo',
  redo: 'redo',
  copy: 'copy',
  cut: 'cut',
  paste: 'paste',
  find: 'search',
  delete: 'deleting the letter under the cursor',
  lineStart: 'going to the start of the line',
  lineEnd: 'going to the end of the line',
  pageDown: 'scrolling down half a screen',
  pageUp: 'scrolling up half a screen',
  wordLeft: 'going back a word',
  wordRight: 'going to the next word',
};

/**
 * English text that only the pages beside home show. It is apart from `en` so that home does not
 * download it. Screens read it through `pageStrings` (./pages).
 */
/** What each kind of selection takes. */
const SELECTIONS: Record<string, string> = { VISUAL: 'it selects letter by letter', 'VISUAL LINE': 'it selects whole lines', 'VISUAL BLOCK': 'it selects a block' };

export const enPages = {
  share: {
    heading: 'Share your result',
    copy: 'Copy result',
    copied: 'Copied! Paste it anywhere.',
    copyFailed: 'Could not copy. Select the text above and copy it yourself.',
    note: 'The text shows your keys and stars, not your path, so it does not spoil the puzzle.',
  },
  anonStats: {
    ask: 'Help make the levels better?',
    what: 'Send anonymous counts: which levels you start, finish or leave, with your key count and stars. No account, no keys pressed.',
    change: 'You can change this under Me > Settings.',
    yes: 'Yes, send',
    no: 'No thanks',
  },
  /** The dojo tab, and what a play gave (Dojo.tsx). The belts are in `strings.growth`: home shows them too. */
  dojo: {
    heading: 'Dojo',
    rank: (n: number) => `Rank ${n}`,
    beltPath: {
      heading: 'Belt path',
      from: (rank: number) => `from rank ${rank}`,
      current: 'you are here',
      reached: 'reached',
      ahead: 'ahead',
    },
    toNext: (into: number, span: number) => `${into} / ${span} XP to the next rank`,
    total: (n: number) => `${n} XP in all`,
    from: { levels: 'Levels', tasks: 'Real tasks', dailies: 'Daily puzzles', reviews: 'Review', quests: 'Weekly quests', kata: 'Kata' } as Record<'levels' | 'tasks' | 'dailies' | 'reviews' | 'quests' | 'kata', string>,
    stance: 'Press i and Esc to switch stance.',
    stances: { normal: 'Normal stance', insert: 'Insert stance' } as Record<'normal' | 'insert', string>,
    map: 'Commands',
    mapHelp: 'A command gains mastery when you use it the way the recommended path does, with no extra keys. Each level counts once a day.',
    areas: { garden: 'Garden of moves', bridge: 'Bridge of jumps', tower: 'Tower of verbs', pool: 'Pool of objects', lookout: 'Lookout of far moves', forge: 'Forge of small tools', library: 'Library of many lines' } as Record<string, string>,
    areaDone: (pct: number) => `${pct}% mastered`,
    mastery: (level: number) => `mastery ${level} of 5`,
    nextUse: (uses: number, next: number) => `${uses}/${next}`,
    mastered: 'fully mastered',
    notLearned: 'not met yet',
    review: 'needs review',
    rewards: 'Looks',
    kinds: { gi: 'Gi color', dojo: 'Dojo', cursor: 'Editor cursor' } as Record<'gi' | 'dojo' | 'cursor', string>,
    names: {
      indigo: 'Indigo', crimson: 'Crimson', forest: 'Forest', sky: 'Sky', violet: 'Violet', gold: 'Gold', ink: 'Ink',
      night: 'Night', dawn: 'Dawn', bamboo: 'Bamboo', snow: 'Snow',
      classic: 'Classic', jade: 'Jade', ember: 'Ember',
    } as Record<string, string>,
    lockedAt: (rank: number) => `opens at rank ${rank}`,
    gained: (xp: number) => `+${xp} XP`,
    noXp: 'No new XP this time: you already earned it here. Try for more stars, or play something new.',
    rankUp: (rank: number, belt: string | null) => `Rank up! You are now rank ${rank}${belt ? `, with a ${belt}` : ''}.`,
    masteryUp: (cmd: string, level: number) => `${k(name(cmd))} reached mastery ${level} of 5.`,
    masteryWhy: 'Mastery grows each time you use a command without extra keys, like the recommended path.',
  },
  /** The end of a chapter, and the page with all of them. */
  chapterEnd: {
    drill: 'Drill this chapter in endless practice',
    title: (ch: number, name: string) => `Chapter ${ch} done: ${name}`,
    next: 'Next:',
    newTasks: 'Now open, a real task to use it on:',
    way: (done: number, total: number) => `${done} of ${total} levels done, more than half the way.`,
    invite: 'You now know every move it starts with. One target after another, no stops: see how fast you get.',
    inviteGo: 'Try it (E)',
    now: 'You can now:',
    /** By chapter: what it lets the player do, in words a beginner knows. */
    canDo: [
      'Open a file in Vim, change it, save it and get out.',
      'Reach any letter without the arrow keys or the mouse.',
      'Cross a line in a few keys, word by word or straight to its ends.',
      'Jump to a letter you can see, in two keys.',
      'Get to any part of a long file, by paragraph, bracket or search.',
      'Add, replace and remove letters and lines where you need them.',
      'Delete, change or copy as far as any move goes.',
      'Change a whole word, string or bracket from anywhere inside it.',
      'Do the last change again with one key.',
      'Cross file paths and code in big steps.',
      'Fix the start or the end of a line without walking there.',
      'Replace a word on one line, or in the whole file at once.',
      'Record an edit and play it on the next lines.',
      'See what you select before you change it.',
      'Go to the next place the same word is used, without typing it.',
      'Set the indent of lines, and turn words to upper or lower case.',
      'Mark a place, keep two copies apart, and act on every line that matches.',
      'Rewrite a whole line in two keys.',
      'Search upward, and change one match after another with a single key.',
      'Take the quotes or the empty line along when you delete or copy.',
      'Sort lines, and do the same edit on every line at once.',
      'Land where you want on the first try: a word end, a column, the next line\'s text.',
      'Fix small things right where they are.',
      'Repeat a command or a macro as many times as you need.',
      'Take back an undo, count numbers up, edit a column, and scroll by half screens.',
      'Look something up elsewhere in the file, and come back.',
      'Change what is inside an HTML tag, or remove the tag with it.',
      'Paste without leaving Insert mode.',
      'Replace in many places, and decide at each one.',
      'Give a whole file the right indent.',
      'Copy and paste between Vim and other programs.',
      'Pick up your last selection and go on with it.',
    ] as readonly string[],
    saved: (levels: number, naive: number, you: number) => `With only h j k l, x and i, ${levels === 1 ? 'one of its levels takes' : `${levels} of its levels take`} ${naive} keys. You did ${levels === 1 ? 'it' : 'them'} in ${you}.`,
    /** What the player can do after each part. */
    parts: [
      'Open a file, move to any place, save and leave.',
      'After this part you can do everyday edits.',
      'Shortcuts for edits you can already do. Take them one at a time.',
      'Small tools for the moments where you still press too much.',
      'Ctrl commands, tags, the clipboard, and changing many places with care.',
    ],
    partDone: (part: number, name: string) => `That was also the end of part ${part}, ${name}.`,
    partLeft: (name: string, chapters: number) => `${plural(chapters, 'more chapter', 'more chapters')} in this part, ${name}.`,
    pathDone: (levels: number, commands: number) => `You walked the whole path: ${levels} levels, ${commands} commands.`,
    pathEnd: 'Now open a file of your own and use a few of them. This page helps with the first day:',
    partCount: (done: number, total: number) => (done === total ? 'done' : `${done} of ${total} levels`),
  },
  game: {
    mission: 'Mission',
    target: 'Make the text look like this',
    thenWq: 'then save with :wq',
    lineMatches: 'line matches',
    lineDiffers: 'line is different',
    extraLines: (n: number) => `${plural(n, 'line', 'lines')} too many`,
    sameLines: (n: number) => plural(n, 'line stays as it is', 'lines stay as they are'),
    goneLines: (n: number) => plural(n, 'line goes away here', 'lines go away here'),
    linesRight: (n: number, total: number) => `${n} of ${plural(total, 'line', 'lines')} right`,
    nowEsc: 'Text matches. Press Esc.',
    thenCopy: 'then copy it to the clipboard',
    nowCopy: 'Text matches. Now copy it with "+y',
    clipboard: 'Clipboard',
    clipboardEmpty: 'empty',
    nowWq: 'Text matches. Save with :wq',
    keys: 'Keys',
    keyLog: 'Key log',
    keyLogEmpty: 'No keys yet.',
    allowed: 'Allowed',
    seeAllowed: 'the Allowed list below',
    newLabel: 'new',
    restart: 'Restart (F2)',
    hint: 'Hint (F4)',
    hintLabel: (n: number): string => (n === 1 ? 'Hint:' : 'Command:'),
    hintFromHere: 'All the keys from here:',
    hintRestart: 'Press F2 to start over. Then press:',
    hintAgain: 'Pressed something else? F4 works it out again.',
    hintFailed: 'The last hint could not be loaded. Check the connection and press F4 again.',
    hintCap: 'Using a hint means at most 2 stars this time.',
    stuck: 'Taking a while? F4 shows a hint (at most 2 stars this try), and F2 starts over.',
    levels: 'Levels',
    goalProgress: (done: number, total: number) => `Target ${Math.min(done + 1, total)} of ${total}`,
    streak: (n: number) => `${n} targets in a row without a wasted key`,
    streakShort: 'no waste',
    /** What this try can still earn. */
    starsNow: (stars: number, n: number) => `${stars} stars: ${n} or fewer`,
    oneStar: 'finish for 1 star',
    waiting: 'Vim is waiting for the rest of this command. Esc cancels it.',
    focusLost: 'Click here or press Esc to keep playing.',
    blocked: (key: string, allowed: readonly string[]) => `${k(key)} is not used in this level. Try: ${allowed.join(' ')}`,
    blockedOther: (name: string) => `${name} is not used in this game.`,
    unknown: (key: string) => `${k(key)} does not start a command you can use here.`,
    exBlocked: (cmd: string, allowed: readonly string[]) =>
      `${k(cmd)} is not used here. ${allowed.length ? `Try ${allowed.map((a) => k(a)).join(' ')}. ` : ''}${COMMAND_LINE}`,
    confirmKey: 'Vim is asking about the marked text: `y` replace, `n` skip, `a` replace all the rest, `l` replace this one and stop, `q` stop.',
    insertKey: 'That key does not work here. Press Esc to go back to Normal mode.',
    blockInsert: 'To type in front of a block, press capital `I`: the text goes on every line. Press Esc and select the block again.',
    selectionTypes: (key: string) => `While text is selected, ${k(key)} does not start typing. Press Esc to end the selection, then ${k(key)}.`,
    noPercent: "Leave out the `%`. Vim already wrote `'<,'>`, which means the selected lines.",
    selectFirst: 'That command is for selected lines here. Select them with `V` first, then press `:`.',
    stillRecording: (reg: string) => `Still recording. Press ${k('q')} to stop, then ${k(`@${reg}`)} plays it.`,
    recordingAgain: (reg: string) => `That ${k('q')} began a new recording, and ${k(reg)} only named it. ${k('q')} ends it: “recording @${reg}” goes away.`,
    cannotGoOn: (cmd: string, follow: readonly string[]) => `${k(cmd)} is not used in this level. Vim is still waiting: finish with ${follow.map(k).join(' ')}, or press Esc to cancel.`,
    otherLines: (word: string, all: boolean) => `${k(word)} is not on the cursor's line, and ${k(':s')} changes only that line. ${all ? `${k(':%s')} works on every line.` : 'Move to the right line first.'}`,
    /** `used`: the mode's name on the bar. */
    otherSelection: (used: string, wanted: string) =>
      `The bar said ${used}: ${SELECTIONS[used] ?? ''}. ${k(wanted)} ${wanted === 'V' ? 'selects whole lines (VISUAL LINE)' : wanted === 'v' ? 'selects from letter to letter (VISUAL)' : 'selects a block (VISUAL BLOCK)'}.`,
    nothingChanged: 'Nothing changed. Check the word to look for, and that the command is complete.',
    firstUse: (cmd: string, what: string) => `✓ First ${k(cmd)}: ${what}`,
    typeInNormal: (key: string, insert: string) => `${k(key)} is not used in this level. Typing text? In Normal mode letters are commands: press ${k(insert)} first.`,
    wqNotYet: 'Not yet: the text does not match the target. Fix it, then :wq again.',
    noMoving: 'Arrow keys are off here. This level needs no moving: if the cursor went astray, F2 starts over.',
    backspaceX: `In Normal mode, Backspace deletes nothing. ${k('x')} deletes the letter under the cursor.`,
    backspaceInsert: (insert: string) => `Backspace deletes only in Insert mode. Press ${k(insert)} first.`,
    thenEsc: 'Type, then press Esc.',
    notYet: 'Not the same yet',
    typing: 'Typing. Esc when done',
    laterGoal: (goal: number, current: number) => `This is target ${goal}. Targets count in order: go to target ${current} first.`,
    modified: 'That Ctrl, Alt or ⌘ shortcut is not used here. The Ctrl commands of Vim start in chapter 24.',
    onLine: (n: number) => `line ${n}`,
    ime: 'Your input method was on. You can leave it on: the game now reads the keys themselves. Press that key again.',
    deadKey: 'That is an accent key: it waits for a second letter. For this symbol, switch your keyboard to the US layout.',
    tabKey: 'Tab does nothing here. Shift+Tab leaves the editor, to reach the buttons.',
    imeTouch: 'Your keyboard is in another input mode. Switch to English input to play.',
    screenKeys: 'The keyboard on the screen does not tell the game which key you pressed. Connect a real one, or play on a computer.',
    /** `keys`: the ones that move here; null in a level that needs no moving. */
    mouse: (keys: readonly string[] | null) =>
      `The mouse does not move the cursor here. ${keys === null ? 'This level needs no moving.' : keys.length > 0 ? `Use ${keys.map(k).join(' ')}.` : 'Use the keyboard.'}`,
    done: 'Level complete!',
    ghost: 'Ghost',
    ghostHelp: (n: number) => `Shows where your best finish (${keysText(n)}) was after the same number of keys.`,
    ghostKeys: (n: number) => `ghost: ${keysText(n)}`,
  },
  settings: {
    display: 'Display',
    textSize: 'Text size',
    sizes: { s: 'Small', m: 'Medium', l: 'Large' } as Record<'s' | 'm' | 'l', string>,
    language: 'Language',
    // Each language names itself, so a player who cannot read the current one still finds theirs.
    languages: { auto: 'Auto', en: 'English', 'zh-TW': '繁體中文' } as Record<'auto' | 'en' | 'zh-TW', string>,
    sound: 'Sound',
    sounds: { off: 'Off', effects: 'Effects only', all: 'Effects and keys' } as Record<'off' | 'effects' | 'all', string>,
    terminal: 'Pure terminal',
    terminalHelp: 'No character art.',
    stats: 'Anonymous stats',
    offline: 'Offline',
    offlineReady: 'Every level is stored in this browser and works without a connection.',
    install: 'Install as an app',
    reset: 'Reset progress',
    resetHelp: 'Deletes every level, star and record in this browser, and in your account if you are signed in.',
    resetConfirm: 'Delete all progress? This cannot be undone.',
    resetYes: 'Delete all',
    resetDone: 'Progress deleted.',
    cancel: 'Cancel',
  },
  map: {
    you: 'you',
    more: (n: number) => ` and ${n} more`,
  },
  /** Answers to keys that do not work (src/core/keyAdvice.ts). */
  advice: {
    key(a: KeyAdvice): string {
      switch (a.kind) {
        case 'foreign': {
          const off = `${k(a.press)} is off here. In Vim, ${DEEDS[a.deed]} is ${k(a.vim)}`;
          if (a.where.at === 'here') return a.insert ? `${off}: press Esc first, then ${k(a.vim)}.` : `${off}.`;
          return a.where.at === 'later' ? `${off}. Chapter ${a.where.chapter} teaches it; this level does not need it.` : `${off}, but this level does not use it.`;
        }
        case 'arrow': {
          const keys = a.keys.map((x) => k(x)).join(' ');
          if (a.mode === 'prompt') return `Arrow keys are off here. ${COMMAND_LINE}`;
          if (a.mode === 'insert') return `Arrow keys are off here. Finish typing and press Esc${keys ? `, then move with ${keys}` : ''}.`;
          return keys ? `Arrow keys are off here. Use ${keys} instead.` : 'Arrow keys are off here. Move with the commands in the Allowed list.';
        }
        case 'moveKey':
          return `${keyName(a.key)} is off here. Use ${k(a.vim)} instead.`;
        case 'typesNothing':
          return `In Normal mode ${keyName(a.key)} types nothing. To type, press ${k(a.insert)} first.`;
        case 'letterCase':
          if (a.caps) return `${keyName(a.key)} and ${k(a.needed)} are different commands. Caps Lock is on: turn it off.`;
          return `${keyName(a.key)} and ${k(a.needed)} are different commands. Here it is ${k(a.needed)}, ${a.needed === a.needed.toUpperCase() ? 'with' : 'without'} Shift.`;
        case 'number': {
          const what = 'In Vim a number repeats the command after it. This level does without: press the command again instead.';
          return a.where.at === 'later' ? `${what} Chapter ${a.where.chapter} teaches numbers.` : what;
        }
        case 'visualUndo':
          return `While text is selected, ${k('u')} is not undo: it makes letters small. Press Esc first, then ${k('u')}.`;
        case 'noUndo':
          return a.moves
            ? `${k(a.press)} would undo a change to the text, and here only the cursor moves. Just move back, or press F2 to start over.`
            : `This level has no undo (${k(a.press)}) yet. F2 starts over.`;
        case 'cannotFollow':
          return `${keyName(a.key)} cannot come after ${k(a.waiting)}. Vim is still waiting for the rest of ${k(a.waiting)}; Esc cancels it.`;
        case 'noSave': {
          const close = a.prompt ? ` Esc closes this line.` : '';
          if (a.ends === 'wq') return `${k(a.press)} is off here. This level saves the Vim way: ${a.insert ? `Esc, then ` : ''}${k(':wq')} and Enter.`;
          const end = a.ends === 'move' ? 'once you reach the last target' : a.insert ? `once the text is right and you press Esc` : 'once the text is right';
          return `No need to save with ${k(a.press)}: the level ends by itself ${end}.${close}`;
        }
        case 'noQuit':
          return `${k(a.press)} does not leave the level. Use “← Levels” at the top.${a.prompt ? ` Esc closes this line.` : ''}`;
      }
    },
    nothingToUndo: (redo: boolean) => `Nothing left to undo: this is the text you started with.${redo ? ` Too far? ${k('<C-r>')} brings the changes back one by one.` : ''}`,
    nothingToRedo: 'Nothing to redo: you are at the last change.',
    /** `keys`: what this level offers for it. */
    needsFirst: (needs: Needs, keys: readonly string[]) =>
      ({
        search: `There is no match to go to: nothing has been searched for yet. Search first${keys.length ? `, with ${keys.map(k).join(' or ')}` : ''}.`,
        find: `This repeats the last ${k('f')} or ${k('t')}, and there was none yet. Press ${k(keys[0] ?? 'f')} and a letter first.`,
        change: `${k('.')} repeats your last change, and you have not changed anything yet. Make the first change yourself.`,
        copy: `There is nothing to paste yet. Copy or delete something first.`,
        macro: `Nothing is recorded there yet. Record it first: ${k('qa')}, your keys, then ${k('q')}.`,
        mark: `That mark is not set yet. Go to the line and press ${k('ma')} first.`,
        played: `${k('@@')} plays the last macro again, and you have not played one yet. Play one first, like ${k('@a')}.`,
        jump: `${k('<C-o>')} goes back to where you jumped from, and you have not jumped yet. ${k('G')}, ${k('gg')} and a search are jumps; ${k('j')} is not.`,
        back: `${k('<C-i>')} goes forward again after ${k('<C-o>')}. Press ${k('<C-o>')} first.`,
        colon: `${k('@:')} repeats your last ${k(':')} command, and there was none yet. Type one first.`,
        selection: `${k('gv')} selects the last selection again, and there was none yet. Select something first.`,
      })[needs],
    notFound: ({ letter, right, turn, other }: NotFound) =>
      `There is no ${keyName(letter)} to the ${right ? 'right' : 'left'} of the cursor on this line.${turn ? ` To look the other way, use ${k(turn)}.` : other ? ` There is ${k(other)}: capital and small letters are different.` : ''}`,
    searchNotFound: (text: string) => `${k(text)} is not in this text. Press ${k('/')} and check the spelling.`,
    typedPast: `This line was already right, and you are still in Insert mode. Backspace removes what you just typed, then press Esc.`,
    cannotDelete: `Not the same yet, and this level has no command to delete. F2 starts over. Next time Backspace fixes a typo before you press Esc.`,
    ledAway: (undo: boolean) => `That typing is not in the target. ${undo ? `${k('u')} takes it back` : 'F2 starts over'}.`,
    capsOn: 'Caps Lock is on. In Normal mode capital letters are different commands: turn it off.',
  },

  stats: {
    summary: 'Progress',
    names: { levels: 'Levels finished', stars: 'Stars', tasks: 'Real tasks finished', dailies: 'Daily puzzles solved', finished: 'Finished plays' },
    top: 'Most used commands',
    topEmpty: 'No finished plays yet.',
    uses: (n: number) => plural(n, 'time', 'times'),
    trend: 'Last 7 days',
    trendHelp: 'Efficiency: recommended keys divided by your keys (100% = as short as recommended).',
    plays: (n: number) => plural(n, 'play', 'plays'),
    noPlays: 'no plays',
    practice: 'Practice these next',
    practiceEmpty: 'Nothing stands out: there is no command you keep missing.',
    practiceWhy: (cmd: string, what: string) => `${k(name(cmd))} ${what}.`,
  },
  achievements: {
    heading: 'Achievements',
    count: (got: number, total: number) => `${got} of ${total} earned`,
    groups: { path: 'Path coach', chapters: 'Chapters', daily: 'Daily and review', dojo: 'Dojo' } as Record<string, string>,
    newOne: 'New achievement!',
    newOnes: 'New achievements!',
    locked: 'locked',
    list: {
      'first-level': ['First steps', 'Finish your first level.'],
      'three-stars': ['Three stars', 'Get 3 stars on any level.'],
      'under-par': ['Under par', 'Finish a level with fewer keys than the recommended path.'],
      'new-best-known': ['Path finder', 'Find a path shorter than any the game knew.'],
      comeback: ['Comeback', 'Play a level again and get more stars than before.'],
      'dot-trick': ['Dot trick', 'Use `.` three times in one level.'],
      'no-hints-chapter': ['On my own', 'Finish every level of a chapter without a hint.'],
      survivor: ['Survivor', 'Finish chapter 0: you can leave Vim now.'],
      mover: ['Mover', 'Finish every movement chapter (0 to 4).'],
      'no-repeat': ['Never twice', 'Finish chapters 0 to 12 and learn macros.'],
      'find-change': ['Find and change', 'Finish chapters 0 to 18.'],
      'ctrl-hand': ['Left hand on Ctrl', 'Finish chapters 0 to 24.'],
      'only-looking': ['Look before you type', 'Finish ten "Only looking" levels.'],
      editor: ['Editor', 'Finish all main levels.'],
      'perfect-chapter': ['Perfect chapter', 'Get 3 stars on every level of a chapter.'],
      'all-three-stars': ['Star collector', 'Get 3 stars on every main level.'],
      'first-task': ['On the job', 'Finish a real task.'],
      'all-tasks': ['Professional', 'Finish every real task.'],
      'first-daily': ['Daily habit', 'Solve a daily puzzle.'],
      'both-tiers': ['Double daily', 'Solve both daily puzzles of the same day.'],
      'seven-days': ['Seven days', 'Solve daily puzzles on 7 different days (any 7, they need not be in a row).'],
      'first-review': ['Fresh memory', 'Pass a review with 3 stars and no hint.'],
      'first-quest': ['Quest done', 'Finish a weekly quest.'],
      'yellow-belt': ['Yellow belt', 'Reach rank 3.'],
      'green-belt': ['Green belt', 'Reach rank 7.'],
      'black-belt': ['Black belt', 'Reach rank 15.'],
      'master-one': ['Master', 'Bring one command to mastery 5.'],
      'half-area': ['Half the garden', 'Reach 50% in one dojo area.'],
    } as Record<string, [string, string]>,
  },
  report: {
    open: 'Report a problem with this level',
    intro: 'Something wrong or confusing? Write it here. Nothing leaves this page until you press the button.',
    message: 'What happened?',
    placeholder: 'What did you expect, and what happened instead?',
    includeKeys: 'Include the keys I pressed',
    preview: 'This is everything the report holds',
    privacy: 'The game adds nothing else about you. On GitHub the report is public, under your GitHub username, so please do not write personal details.',
    github: 'Continue on GitHub ↗',
    copy: 'Copy the text',
    writeFirst: 'Write what happened first.',
    next: 'GitHub opens in a new tab with this text and asks you to submit it. That needs a GitHub account. Without one, copy the text and send it to whoever gave you the link.',
    copied: 'Copied.',
    copyFailed: 'Could not copy. The text is selected: press Ctrl+C or ⌘C.',
    issue: {
      title: (level: string) => `Problem in "${level}"`,
      colon: ': ',
      level: 'Level',
      shown: 'Last message',
      browser: 'Browser',
      lang: 'Language',
      keys: (n: number) => `Keys pressed (${n}):`,
      keysCut: (n: number) => `the first ${n} are left out`,
    },
  },
  privacy: {
    heading: 'What the server keeps about you',
    items: [
      'Your username. Your password and recovery code only as scrambled text that cannot be turned back. No email.',
      'Your progress, the same as in this browser. Other players cannot see it.',
      'For everyone to see on the leaderboard: your username, how many levels you finished, and your fewest keys.',
      'Your network address, for at most two days, to stop floods and password guessing.',
    ],
    remove: 'Delete account removes all of this at once. The server’s backups forget it after 7 days. Feedback you sent stays, without your name.',
    without: 'If you play without an account, your progress stays in this browser.',
  },
  feedback: {
    heading: 'Feedback',
    intro: 'Found a bug or have an idea? Tell me here.',
    kinds: { bug: 'Bug', idea: 'Idea', other: 'Other' } as Record<string, string>,
    kindLabel: 'Kind',
    message: 'Message',
    placeholder: 'What happened, or what would you like?',
    sent: 'Thank you! Your feedback was sent.',
    send: 'Send',
    privacy: 'Sent with it: your browser name and version, the language, the level you just played, and your username if you are signed in. Please do not write personal details.',
    errors: {
      tooLong: 'The message is too long (at most 2000 characters).',
      rateLimited: 'You sent a lot just now. Try again in an hour.',
      offline: 'Cannot reach the server. Check your connection.',
      server: 'Could not send it. Try again later.',
    } as Record<string, string>,
  },
  coach: {
    ways: 'Other sensible ways',
    yourWay: 'your way',
    tookWay: (name: string, keys: number, recommended: number) => `Your way: ${name}, ${keysText(keys)}. The recommended path takes ${recommended}, and both are good ways to do this.`,
    tip(tip: CoachTip): string {
      switch (tip.kind) {
        case 'beat':
          if (tip.isShortest) return `You beat the recommended path: ${tip.player} keys instead of ${tip.recommended}. No path with these commands is shorter.`;
          if (tip.newBest) return `New best known: your ${tip.player}-key path is shorter than any we knew.`;
          return `You beat the recommended path: ${tip.player} keys instead of ${tip.recommended}.`;
        case 'matched':
          return tip.isShortest
            ? `${keysText(tip.player)}, the same as the recommended path. No path is shorter.`
            : `${keysText(tip.player)}, the same as the recommended path.`;
        case 'slips':
          return `Your way was as good as the recommended one: ${keysText(tip.clean)}. The other ${tip.player - tip.clean} went into slips you fixed yourself: ${tip.fixes.map((f) => `${keyName(f.key)}${f.count > 1 ? ` ×${f.count}` : ''}`).join(', ')}.`;
        case 'segment': {
          const better = `${k(tip.betterKeys)} gets there in ${keysText(tip.betterKeys.length)}.`;
          if (tip.pattern === 'repeat' && tip.repeatKey)
            return `To reach target ${tip.goal}, you pressed ${k(tip.repeatKey)} ${tip.repeatCount} times in a row. ${better}`;
          if (tip.pattern === 'backtrack')
            return `To reach target ${tip.goal}, you moved away and came back (${keysText(tip.playerKeys.length)}). ${better}`;
          return `To reach target ${tip.goal}, you used ${keysText(tip.playerKeys.length)} (${k(tip.playerKeys)}). ${better}`;
        }
        case 'habit': {
          if (tip.habit === 'insertBackspace') return `You pressed Backspace ${tip.count} times in Insert mode.`;
          const again = tip.count > 1 ? ` You did this ${tip.count} times.` : '';
          if (tip.habit === 'deleteThenType' && tip.suggestion && tip.playerKeys)
            return `You deleted and then started typing with ${k(tip.playerKeys)}. ${k(tip.suggestion)} does both in ${keysText(tip.suggestion.length)}.${again}`;
          if (tip.habit === 'repeatChange' && tip.playerKeys)
            return `You typed the same change (${k(tip.playerKeys)}, ${keysText(tip.playerKeys.length)}) ${tip.count} times in a row. After the first one, ${k('.')} repeats it in 1 key.`;
          if (tip.habit === 'visualOp' && tip.suggestion && tip.playerKeys)
            return `You selected first and then ran a command: ${k(tip.playerKeys)} (${keysText(tip.playerKeys.length)}). ${k(tip.suggestion)} does the same in ${keysText(tip.suggestion.length)}.${again}`;
          if (tip.habit === 'earlyWq' && tip.playerKeys)
            return `You saved with ${k(':wq')} before the text matched, so the level did not end (${keysText(tip.playerKeys.length)}).${again}`;
          if (tip.habit === 'undone' && tip.playerKeys)
            return `You made a change and then undid it with ${k('u')} (${k(tip.playerKeys)}).${again}`;
          const did = `You pressed ${k(tip.key)} ${tip.count} times in a row.`;
          if (!tip.suggestion) return `${did} That deletes one letter at a time.`;
          const verb = tip.habit === 'repeatX' ? 'deletes the same text in' : 'gets there in';
          return `${did} ${k(tip.suggestion)} ${verb} ${keysText(tip.suggestion.length)}.`;
        }
        case 'editLine':
          return `To change line ${tip.line}, you used ${keysText(tip.playerKeys.length)} (${k(tip.playerKeys)}). The recommended path uses ${keysText(tip.betterKeys.length)} there: ${k(tip.betterKeys)}.`;
        case 'compare':
          return `You used ${tip.player} keys. The recommended path uses ${tip.recommended}: ${k(tip.betterKeys)}.`;
      }
    },
    /** What each command does, as a phrase that follows the command's name. Keys match the allowed list. */
    command: {
      h: 'moves one letter left',
      j: 'moves one line down',
      k: 'moves one line up',
      l: 'moves one letter right',
      w: 'jumps to the start of the next word',
      b: 'jumps back to the start of a word',
      e: 'jumps to the end of a word',
      W: 'jumps to the next big word, where only spaces count, so a whole path or link is one word',
      B: 'jumps back to the start of a big word, where only spaces count',
      E: 'jumps to the end of a big word, the last letter before a space',
      '0': 'goes to the very start of the line',
      '^': 'goes to the first letter of the line, after the spaces',
      $: 'goes to the end of the line',
      f: 'jumps right to the letter you type after it',
      F: 'jumps left to the letter you type after it',
      t: 'stops just before the letter you type after it',
      T: 'goes left and stops just after the letter you type after it',
      ';': 'repeats your last `f` or `t` jump in the same direction',
      ',': 'repeats your last `f` or `t` jump backward',
      count: 'repeats the command, so `3w` is `w` three times',
      gg: 'goes to the first line',
      G: 'goes to the last line',
      '9G': 'goes to line 9: the number is the line number',
      '{': 'jumps up to the previous empty line',
      '}': 'jumps down to the next empty line',
      '%': 'jumps to the matching bracket',
      '/': 'jumps to the text you type after it (then Enter)',
      n: 'jumps to the next match of your last search',
      '*': 'searches for the word under the cursor and jumps to its next use',
      '#': 'searches for the word under the cursor and jumps back to its previous use',
      i: 'starts typing before the cursor',
      a: 'starts typing after the cursor',
      A: 'starts typing at the end of the line, wherever the cursor is',
      I: 'starts typing at the first letter of the line, wherever the cursor is',
      D: 'deletes from the cursor to the end of the line',
      C: 'deletes from the cursor to the end of the line, then starts typing',
      J: 'joins the next line onto this one, with one space between',
      '~': 'switches a letter between upper and lower case and moves right',
      o: 'opens a new line below and starts typing',
      O: 'opens a new line above and starts typing',
      x: 'deletes the letter under the cursor',
      r: 'replaces one letter with the one you type next, and stays in Normal mode',
      u: 'undoes the last change',
      dd: 'deletes the whole line',
      d: 'deletes everything the motion after it moves over',
      c: 'deletes what the motion after it moves over, then starts typing',
      y: 'copies what the motion after it moves over',
      yy: 'copies the whole line',
      p: 'pastes after the cursor, or below for a whole line',
      P: 'pastes before the cursor, or above for a whole line',
      iw: 'means the word under the cursor, from any letter in it',
      aw: 'means the word plus one space next to it',
      'i"': 'means the text inside the quotes around the cursor',
      'i(': 'means the text inside the brackets around the cursor',
      'i{': 'means the text inside the curly braces around the cursor',
      'i[': 'means the text inside the square brackets around the cursor',
      ip: 'means the block of lines around the cursor',
      '.': 'repeats your last change',
      q: 'records keys into a register: `qa` starts, `q` stops',
      '@': 'plays the keys recorded in a register, for example `@a`; a number before it plays them that many times',
      '@@': 'plays the last macro again',
      v: 'starts selecting characters at the cursor; move to grow the selection, then `d`, `c` or `y` acts on it',
      V: 'selects whole lines; move up or down to add lines, then `d`, `c` or `y`',
      ':wq': 'saves and quits (press Enter after it)',
      ':s': 'replaces text on the cursor line, `:s/old/new/`, or every match with g at the end',
      ':%s': 'replaces text on every line of the file, `:%s/old/new/g`',
      ':g': 'runs a command on every line that matches, for example `:g/debug/d` deletes them all',
      ':%s///c': 'replaces like `:%s`, but asks at every match, `:%s/old/new/gc`',
      ":'<,'>s": 'replaces only in the selected lines: `V`, then `:s/old/new/g`',
      ":'<,'>sort": 'sorts only the selected lines',
      ':norm': 'runs Normal-mode keys on lines, for example `:%norm A;` adds ; to every line',
      ':sort': 'sorts the lines of the file',
      '?': 'searches upward; type the text, then Enter',
      N: 'goes to the search match in the other direction',
      gn: 'is the next match of your last search; `cgn` changes it, and `.` changes the next one',
      cc: 'replaces the whole line and keeps its indent',
      S: 'replaces the whole line and keeps its indent (the same as `cc`)',
      'a"': 'means a string together with its quotes',
      "i'": 'means the text inside the single quotes around the cursor',
      ap: 'means a paragraph and the empty line after it',
      'i<': 'means the text inside the angle brackets around the cursor',
      ':v': 'runs a command on every line that does not match, for example `:v/keep/d`',
      '>>': 'indents the line, from anywhere on it',
      '<<': 'unindents the line, from anywhere on it',
      '>': 'indents every line a motion covers, for example `>}` for the paragraph',
      '<': 'unindents every line a motion covers, for example `<}` for the paragraph',
      gU: 'makes the text a motion covers upper case, for example `gUiw` for the word',
      gu: 'makes the text a motion covers lower case, for example `guiw` for the word',
      gUU: 'makes the whole line upper case',
      guu: 'makes the whole line lower case',
      m: 'sets a mark you can jump back to, for example `ma`',
      "'": "jumps to the line of a mark, for example `'a`; after `d` it deletes up to the mark",
      '==': 'gives the line the indent it should have, however far off it is',
      '=': 'straightens every line a motion covers: `=ip` for the paragraph, `gg=G` for the whole file',
      '"+': 'names the clipboard: `"+p` pastes from other programs, `"+y` copies for them',
      '<C-r>+': 'pastes the clipboard while you are typing',
      gv: 'selects the same text again',
      '"': 'picks a register for the next copy or paste; `"0p` pastes your last copy even after a delete',
      ':': 'opens the command line, for example `:wq` to save and quit',
      ge: 'goes back to the end of the previous word',
      gE: 'goes back to the end of the previous big word, where only spaces count',
      '+': 'goes down a line to its first letter, after the spaces',
      '-': 'goes up a line to its first letter, after the spaces',
      _: 'goes to the first letter of the line, like `^`',
      '|': 'goes to a column: `21|` is column 21 of the line',
      X: 'deletes the letter before the cursor',
      s: 'deletes the letter under the cursor and starts typing',
      Y: 'copies the whole line, like `yy`',
      'g~': 'switches upper and lower case over a motion, for example `g~w`',
      'g~~': 'switches upper and lower case of the whole line',
      '@:': 'runs your last `:` command again; `@@` repeats it after that',
      '<C-r>': 'redoes: it brings back a change you undid with `u`',
      '<C-d>': 'moves half a screen down',
      '<C-u>': 'moves half a screen up',
      '<C-a>': 'adds 1 to the number under the cursor or after it; `10<C-a>` adds 10',
      '<C-x>': 'subtracts 1 from the number under the cursor or after it; `5<C-x>` subtracts 5',
      '<C-r>0': 'pastes the last copied text while you are typing',
      '<C-r>"': 'pastes the last deleted or copied text while you are typing',
      it: 'means the text between a start tag and its end tag, for example `cit`',
      at: 'means a tag with everything in it, from `<` of the start tag to `>` of the end tag',
      '<C-o>': 'goes back to where you were before the last jump',
      '<C-i>': 'goes forward again after `<C-o>`',
      gd: 'goes to where the word under the cursor is defined',
      '<C-v>': 'selects a rectangle; then `d` deletes it, and `I` or `A` types on every line',
    } as Record<string, string>,
    /** When to reach for a command: ends the sentence in `next`. Keys as in `command`. */
    when: {
      'w': 'the place you want is a few words to the right',
      'b': 'the place you want is a few words back',
      'e': 'you need the end of a word, for example to add letters to it',
      'W': 'a path, a link or other text full of dots and slashes is in the way',
      'B': 'you want the start of a path or a link',
      'E': 'you want the end of a path, a link or a file name',
      '0': 'you need the very first column, also before an indent',
      '^': 'the line has an indent and you want its first letter',
      '$': 'you want the end of the line, or a place close to it',
      'f': 'you can see the letter you want to go to on this line',
      'F': 'the letter you want is on this line, but to the left',
      't': 'a change has to stop just before a letter, such as a comma',
      'T': 'a change has to stop just after a letter to the left',
      ';': '`f` stopped at the right letter, but too early',
      ',': 'you went one too far with `f` or `;`',
      'gg': 'you want the top of the file',
      'G': 'you want the bottom of the file',
      '9G': 'you know the number of the line you want',
      '{': 'you want the block of text above',
      '}': 'you want to pass a whole block of text',
      '%': 'you want to know where a bracket ends, or to take everything up to it',
      '/': 'the place is far away and you know what is written there',
      '?': 'the text you want is above you',
      'n': 'there are more places with the text you just searched for',
      'N': 'you went past the match you wanted',
      '*': 'you want to see where else this name is used',
      '#': 'you want to see where this name came from, further up',
      'a': 'the new text goes after the letter you are on',
      'A': 'something is missing at the end of the line',
      'I': 'something is missing at the start of the line',
      'D': 'the rest of the line has to go',
      'C': 'the rest of the line has to be written again',
      'J': 'one sentence or statement is spread over two lines',
      '~': 'one letter has the wrong case',
      'o': 'you want to write on a new line below',
      'O': 'you want to write on a new line above',
      'r': 'exactly one letter is wrong',
      'dd': 'the whole line has to go, or has to move',
      'd': 'you can say with one motion what has to go',
      'c': 'you delete something only to type something else there',
      'y': 'you need the same text again somewhere else',
      'yy': 'a new line looks almost like one you have',
      'p': 'the text you need was just copied or deleted',
      'P': 'the copy belongs in front of the cursor or above the line',
      'iw': 'you want to change a word and stand somewhere in it',
      'aw': 'a word has to go together with its space',
      'i"': 'the text between quotes has to change',
      'i(': 'the arguments of a call have to change',
      'i{': 'the inside of a block has to change and the braces stay',
      'i[': 'the items of a list have to change and the brackets stay',
      'ip': 'you want a whole block and stand somewhere in it',
      'ap': 'a whole block has to move or go, with its empty line',
      '.': 'the next place needs exactly the change you just made',
      'q': 'many lines need the same few edits in a row',
      '@': 'you have recorded the edits and the next line needs them',
      '@@': 'you just played a macro and want it once more',
      'v': 'you want to see the text before you change it, or no motion fits',
      'V': 'you want to work on a few whole lines and see which ones',
      ':s': 'something on this line has to change and you are not near it',
      ':%s': 'the same text has to change in the whole file',
      ':g': 'the lines that have to go share a word',
      ':v': 'the lines you want to keep share a word',
      ':%s///c': 'only some of the matches should change',
      ':\'<,\'>s': 'a replacement should stay inside a few lines',
      ':\'<,\'>sort': 'only a part of the file has to be sorted',
      ':norm': 'every line needs an edit you can do with a few keys',
      ':sort': 'lines have to be in order',
      'gn': 'the same word needs the same change in several places',
      'cc': 'a line has to be written again, but its indent is right',
      'S': 'a line has to be written again, but its indent is right',
      'a"': 'a whole string has to go, quotes too',
      'i\'': 'the text between single quotes has to change',
      'i<': 'the types between < and > have to change',
      '>>': 'one line needs more indent',
      '<<': 'one line needs less indent',
      '>': 'several lines need more indent',
      '<': 'several lines need less indent',
      'gU': 'a name has to be in capitals, like a constant',
      'gu': 'a word is in capitals and should not be',
      'gUU': 'a whole line has to be in capitals',
      'guu': 'a whole line is in capitals and should not be',
      'm': 'you want to come back to a line, or act on everything up to it',
      '\'': 'you have set a mark and want to go back to it, or act up to it',
      '==': 'one line has the wrong indent',
      '=': 'a block or a whole file has the wrong indent, for example after pasting',
      '"+': 'text has to come from another program, or go to one',
      '<C-r>+': 'you are typing and need what another program copied',
      'gv': 'the same lines need one more command',
      '"': 'you deleted something since you copied, and still need the copy',
      'ge': 'you want the end of the word before this one',
      'gE': 'you want the end of the path or link before this one',
      '+': 'you want to start at the first letter of the next line',
      '-': 'you want to start at the first letter of the line above',
      '|': 'an error message names a column',
      'X': 'the wrong letter is just before the cursor',
      's': 'one letter has to become several',
      'Y': 'you need the whole line again',
      'g~': 'a few words were typed with Caps Lock on',
      'g~~': 'a whole line was typed with Caps Lock on',
      '@:': 'you just ran a `:` command and another line needs it too',
      '<C-r>': 'you pressed `u` once too often',
      '<C-d>': 'you read down a long file',
      '<C-u>': 'you want to see again what is above, in a long file',
      '<C-a>': 'a number has to go up',
      '<C-x>': 'a number has to go down',
      '<C-r>0': 'you are typing and need the text you copied',
      '<C-r>"': 'you want to put something around a text',
      'it': 'the text between two tags has to change',
      'at': 'a whole link, button or list item has to go',
      '<C-o>': 'you went to look at something and want to come back',
      '<C-i>': 'you went back once too often with `<C-o>`',
      'gd': 'you want to see where a name is set',
      '<C-v>': 'the same columns change on several lines',
    } as Record<string, string>,
    /** When a command the player did not use would have helped, as one sentence. */
    next: (name: string, when: string): string => `Next time: use ${k(name)} when ${when}.`,
    /** The technique the better path uses and the player did not, with what it does. */
    missed(names: readonly string[]): string {
      const label = (n: string) => (n === 'count' ? 'a number before a command' : k(n));
      const what = (n: string) => enPages.coach.command[n] ?? '';
      if (names.length === 1) return `You did not use ${label(names[0]!)}, which ${what(names[0]!)}.`;
      const sentences = names.map((n) => {
        const l = label(n);
        return `${l[0]!.toUpperCase()}${l.slice(1)} ${what(n)}.`;
      });
      return `You did not use ${names.map(label).join(' or ')}. ${sentences.join(' ')}`;
    },
    why: {
      w: '`w` jumps over a whole word at once.',
      b: '`b` jumps back over a whole word at once.',
      e: '`e` lands right on the last letter of a word.',
      dollar: '`$` goes to the end of the line in one key, however far it is.',
      zero: '`0` goes to the start of the line in one key.',
      caret: '`^` goes to the first letter of the line, skipping the spaces.',
      visualOp: 'A verb like `d` takes a motion directly, so there is no need to select first.',
      saveOnce: '`:wq` ends the level only when the text matches. Fix everything first, then save once.',
      undone: 'Look where the cursor is before a change. `u` fixes mistakes, but the change and the `u` both count.',
      keepColumn: '`j` and `k` remember your column across a short line. An `h` or `l` on the way makes Vim forget it.',
      sticky: 'After `$`, `j` and `k` stay at the end of each line, even when the lines have different lengths.',
      wrapW: 'At the end of a line, `w` goes on to the first word of the next line.',
      direct: 'Each key should bring you closer. Plan the route before you move.',
      find: '`f` plus a letter jumps straight to that letter on the line.',
      till: '`t` plus a letter stops just before that letter.',
      repeatFind: '`;` repeats your last `f` or `t` jump, so you do not type the letter again.',
      repeatFindBack: '`,` repeats your last `f` or `t` jump backward, so you can go back without typing the letter again.',
      count: 'A number before a command repeats it, so `5j` is 2 keys instead of 5.',
      fileEdge: '`gg` and `G` jump to the first and last line in one go.',
      paragraph: '`{` and `}` jump over a whole block of lines to the next empty line.',
      percent: '`%` jumps to the matching bracket.',
      search: '`/` jumps to the text you type, anywhere in the file.',
      deleteOp: '`d` plus a motion deletes everything the motion moves over.',
      changeOp: '`c` plus a motion deletes and starts typing in one go.',
      textObject: 'Text objects like `iw` and `i"` work from anywhere inside, so you do not need to move first.',
      dot: '`.` repeats your last change in one key.',
      cInstead: 'Next time, leave Insert mode and use `c` with a motion: it deletes and starts typing in one go.',
      dInstead: 'Next time, press Esc first: in Normal mode, `d` with a motion deletes a lot at once.',
      xInstead: 'After many wrong letters, you can also press Esc and delete them with `x` in Normal mode.',
      oneByOne: 'Each `x` deletes one letter. Look for a command that removes the whole piece.',
      ge: '`ge` goes back to the end of the previous word in one move.',
      lineStart: '`+` and `-` go to the first letter of the next or previous line, whatever the indent.',
      column: 'A number and `|` goes straight to that column of the line.',
      deleteThenType: '`c` with a motion, `s`, `cc` and `C` delete and start typing at once, so no `i` is needed after.',
      redo: '`<C-r>` brings back what `u` undid, so nothing has to be typed again.',
      halfScreen: '`<C-d>` and `<C-u>` move half a screen at a time, many lines in one key.',
      number: '`<C-a>` and `<C-x>` find the number on the line and do the sum, so you do not type digits.',
      jumpBack: '`<C-o>` goes back to the exact place you jumped from, so you do not look for it again.',
      insertPaste: '`<C-r>` and a register name paste while you are typing, so you do not have to stop.',
      declaration: '`gd` jumps to where the word under the cursor is defined, without typing it.',
      block: '`<C-v>` selects a rectangle, so one change reaches the same columns on every line.',
    } satisfies Record<WhyCode, string>,
  },
};

export type PageStrings = typeof enPages;
