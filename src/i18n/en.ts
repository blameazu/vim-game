import type { CoachTip, WhyCode } from '../core/coach';
import type { Key } from '../core/types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const keysText = (n: number) => plural(n, 'key', 'keys');
const k = (keys: readonly Key[] | Key) => `\`${Array.isArray(keys) ? keys.join('') : keys}\``;

/** All interface text. Add another locale by copying this object's shape. */
export const en = {
  appTitle: 'Vim Path Coach',
  appTagline: 'Learn Vim with fewer keys.',
  mobileNotice: 'This game needs a physical keyboard. Please play on a computer.',
  loading: 'Loading…',
  error: {
    heading: 'Something went wrong',
    body: 'Your progress is saved. Reloading the page usually fixes this (a new version may have been installed).',
    reload: 'Reload',
    home: 'Back to home',
  },
  storageNotice: 'Progress cannot be saved in this browser. You can still play.',

  chapters: {
    0: 'Survival',
    1: 'Basic movement',
    2: 'Words and lines',
    3: 'Precise jumps',
    4: 'Big jumps',
    5: 'Basic editing',
    6: 'Verbs + motions',
    7: 'Text objects',
    8: 'Repeat',
    9: 'Big words',
    10: 'Line shortcuts',
    11: 'Substitute',
    12: 'Macros',
  } as Record<number, string>,

  select: {
    locked: 'Locked',
    lockedHint: 'Finish the previous level first.',
    challenge: 'challenge',
    practice: 'practice',
    keysHelp: 'Use Tab to move between levels and Enter to start.',
    best: (n: number) => `best ${keysText(n)}`,
    starsLabel: (n: number) => `${n} of 3 stars`,
    chapterMeta: (done: number, total: number, stars: number, max: number) => `${done}/${total} · ★ ${stars}/${max}`,
    sideLabel: 'Today',
    progress: 'Your progress',
    export: 'Export',
    import: 'Import',
    reset: 'Reset',
    exported: 'Progress saved to a file.',
    importBad: 'That file is not a Vim Path Coach progress file.',
    importConfirm: 'Replace your current progress with the file?',
    importYes: 'Replace',
    importDone: 'Progress imported.',
    resetConfirm: 'Delete all progress? This cannot be undone.',
    resetYes: 'Delete all',
    resetDone: 'Progress deleted.',
    cancel: 'Cancel',
    textSize: 'Text size',
    sizes: { s: 'Small', m: 'Medium', l: 'Large' } as Record<'s' | 'm' | 'l', string>,
    language: 'Language',
    // Each language names itself, so a player who cannot read the current one still finds theirs.
    languages: { auto: 'Auto', en: 'English', 'zh-TW': '繁體中文' } as Record<'auto' | 'en' | 'zh-TW', string>,
  },

  home: {
    today: (date: string) => `Today (${date}, UTC)`,
    todayHelp: 'Two new puzzles at 00:00 UTC, the same for everyone.',
    nextIn: (h: number, m: number) => `Next ones in ${h > 0 ? `${h} h ` : ''}${m} min.`,
    continue: 'Continue:',
    allDone: 'Every level done.',
    leadLevels: (n: number) => `of ${n} levels`,
    leadStars: (n: number) => `of ${n} stars`,
    lockedShort: 'locked',
    start: 'Start:',
    tier: { beginner: 'Beginner', advanced: 'Advanced' } as Record<'beginner' | 'advanced', string>,
    dailyLocked: (chapter: string) => `Finish the chapter "${chapter}" to open this.`,
    dailyDone: (stars: number, keys: number) => `Done today: ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${keysText(keys)}`,
    dailyOpen: 'Not played yet today',
    dailyPastDone: (stars: number, keys: number) => `Done: ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${keysText(keys)}`,
    dailyPastOpen: 'Not played',
    dailyCounts: (week: number, run: number) =>
      `Days done this week: ${week} of 7.${run >= 2 ? ` ${run} days in a row. Nice!` : ''}`,
    dailyCountsNone: 'Solve a daily puzzle on its day to count it here.',
    earlier: 'Earlier puzzles',
    earlierHelp: 'Missed a day? Replays do not count toward days done.',
    review: 'Review',
    reviewEmpty: 'Nothing to review. Check back tomorrow.',
    reviewItem: (cmd: string) => `Practice ${k(cmd)}`,
    reviewMissed: (cmd: string, n: number, title: string) =>
      `You left out ${k(cmd)} ${n === 1 ? 'once' : `${n} times`} when it would have helped, last in "${title}".`,
    reviewDue: (days: number) =>
      `You practiced this ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}. A quick check keeps it fresh.`,
    reviewIn: (title: string) => `Level: ${title}`,
    tasks: 'Real tasks',
    tasksHelp: 'everyday edits',
    taskLocked: (chapter: string) => `Finish the chapter "${chapter}" first.`,
    stats: 'Stats',
    play: 'Play',
  },

  modeLabel: {
    daily: (tier: string, replayOf: string | null) => `Daily · ${tier} ·${replayOf ? ` replay ${replayOf} ·` : ''}`,
    review: (cmd: string) => `Review ${cmd} ·`,
    task: 'Task ·',
  },

  stats: {
    heading: 'Your stats',
    back: '← Home',
    finished: (n: number) => `Finished plays: ${n}`,
    summary: 'Progress',
    levels: (done: number, total: number) => `Levels finished: ${done} of ${total}`,
    stars: (got: number, total: number) => `Stars: ${got} of ${total}`,
    tasks: (done: number, total: number) => `Real tasks finished: ${done} of ${total}`,
    dailies: (n: number) => `Daily puzzles solved: ${n}`,
    top: 'Most used commands',
    topEmpty: 'No finished plays yet.',
    uses: (n: number) => plural(n, 'time', 'times'),
    trend: 'Last 7 days',
    trendHelp: 'Efficiency: recommended keys divided by your keys (100% = as short as recommended).',
    plays: (n: number) => plural(n, 'play', 'plays'),
    noPlays: 'no plays',
    practice: 'Practice these next',
    practiceEmpty: 'Nothing stands out yet. Keep playing!',
    practiceWhy: (cmd: string, what: string) => `${k(cmd)} ${what}.`,
  },

  share: {
    heading: 'Share your result',
    copy: 'Copy result',
    copied: 'Copied! Paste it anywhere.',
    copyFailed: 'Could not copy. Select the text above and copy it yourself.',
    note: 'The text shows your keys and stars, not your path, so it does not spoil the puzzle.',
  },

  growth: {
    heading: 'Dojo',
    open: 'Dojo',
    back: '← Home',
    monkLabel: (rank: number, belt: string) => `Your monk: rank ${rank}, ${belt}`,
    rank: (n: number) => `Rank ${n}`,
    belts: {
      white: 'white belt',
      yellow: 'yellow belt',
      orange: 'orange belt',
      green: 'green belt',
      blue: 'blue belt',
      purple: 'purple belt',
      brown: 'brown belt',
      black: 'black belt',
    } as Record<string, string>,
    toNext: (into: number, span: number) => `${into} / ${span} XP to the next rank`,
    total: (n: number) => `${n} XP in all`,
    from: { levels: 'Levels', tasks: 'Real tasks', dailies: 'Daily puzzles', reviews: 'Review', quests: 'Weekly quests', kata: 'Kata' } as Record<'levels' | 'tasks' | 'dailies' | 'reviews' | 'quests' | 'kata', string>,
    xpHelp: 'XP comes from finishing levels (more for more stars), real tasks, daily puzzles, review and weekly quests. Playing a level again with the same stars gives nothing.',
    stance: 'Press i for the Insert stance and Esc for the Normal stance. Esc in the Normal stance goes home.',
    stances: { normal: 'Normal stance', insert: 'Insert stance' } as Record<'normal' | 'insert', string>,
    map: 'Dojo map',
    mapHelp: 'Mastery grows when you use a command the recommended path needs, with no extra keys. Each level counts once a day, so play different levels on different days. The numbers show good uses so far and how many the next star needs.',
    areas: { garden: 'Garden of moves', bridge: 'Bridge of jumps', tower: 'Tower of verbs', pool: 'Pool of objects' } as Record<string, string>,
    areaDone: (pct: number) => `${pct}% mastered`,
    mastery: (level: number) => `mastery ${level} of 5`,
    nextUse: (uses: number, next: number) => `${uses}/${next}`,
    mastered: 'fully mastered',
    notLearned: 'not met yet',
    review: 'needs review',
    rewards: 'Rewards',
    rewardsHelp: 'Looks only: rewards never change scores or open levels. New ones open as your rank goes up.',
    kinds: { gi: 'Gi color', dojo: 'Dojo', cursor: 'Editor cursor' } as Record<'gi' | 'dojo' | 'cursor', string>,
    names: {
      indigo: 'Indigo', crimson: 'Crimson', forest: 'Forest', sky: 'Sky', violet: 'Violet', gold: 'Gold', ink: 'Ink',
      night: 'Night', dawn: 'Dawn', bamboo: 'Bamboo', snow: 'Snow',
      classic: 'Classic', jade: 'Jade', ember: 'Ember',
    } as Record<string, string>,
    lockedAt: (rank: number) => `opens at rank ${rank}`,
    terminal: 'Pure terminal mode',
    terminalHelp: 'Hides all character art. Your rank and rewards stay.',
    gained: (xp: number) => `+${xp} XP`,
    noXp: 'No new XP this time: you already earned it here. Try for more stars, or play something new.',
    rankUp: (rank: number, belt: string | null) => `Rank up! You are now rank ${rank}${belt ? `, with a ${belt}` : ''}.`,
    masteryUp: (cmd: string, level: number) => `${k(cmd)} reached mastery ${level}.`,
  },

  achievements: {
    heading: 'Achievements',
    help: 'Earned achievements stay forever. Locked ones show how to get them.',
    count: (got: number, total: number) => `${got} of ${total} earned`,
    groups: { path: 'Path coach', chapters: 'Chapters', daily: 'Daily and review', dojo: 'Dojo' } as Record<string, string>,
    newOne: 'New achievement!',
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
      editor: ['Editor', 'Finish all main levels.'],
      'perfect-chapter': ['Perfect chapter', 'Get 3 stars on every level of a chapter.'],
      'all-three-stars': ['Star collector', 'Get 3 stars on every main level.'],
      'first-task': ['On the job', 'Finish a real task.'],
      'all-tasks': ['Professional', 'Finish every real task.'],
      'first-daily': ['Daily habit', 'Solve a daily puzzle.'],
      'both-tiers': ['Double daily', 'Solve both daily puzzles of the same day.'],
      'seven-days': ['Seven days', 'Solve daily puzzles on 7 different days (any 7, not in a row).'],
      'first-review': ['Fresh memory', 'Pass a review with 3 stars and no hint.'],
      'first-quest': ['Quest done', 'Finish a weekly quest.'],
      'yellow-belt': ['Yellow belt', 'Reach rank 3.'],
      'green-belt': ['Green belt', 'Reach rank 7.'],
      'black-belt': ['Black belt', 'Reach rank 15.'],
      'master-one': ['Master', 'Bring one command to mastery 5.'],
      'half-area': ['Half the garden', 'Reach 50% in one dojo area.'],
    } as Record<string, [string, string]>,
  },

  quests: {
    heading: 'This week',
    help: 'New every Monday (UTC). 30 XP each.',
    kinds: {
      levels: (n: number) => `Finish ${n} different levels with 2 stars or more.`,
      daily: (n: number) => `Solve ${n} daily puzzles.`,
      stars: (n: number) => `Get 3 stars on ${n} different levels.`,
      under: (n: number) => `Finish ${n} levels in no more keys than the recommended path.`,
    },
    skill: (cmd: string, n: number) => `Use ${k(cmd)} well in ${n} different levels: like the recommended path, with no extra keys.`,
    progress: (n: number, target: number) => `${n}/${target}`,
    done: 'done, +30 XP',
    practice: 'Practice',
    finished: (text: string) => `Quest done: ${text} +30 XP`,
  },

  kata: {
    heading: 'Kata',
    help: 'Four random targets. Match the solver’s shortest path. The first 3 rounds a day give 10 XP each.',
    sets: { lines: 'Words and lines', finds: 'Precise jumps', jumps: 'Big jumps' } as Record<string, string>,
    commands: (list: string) => `Commands: ${list}`,
    locked: (chapter: string) => `Finish the chapter "${chapter}" to open this.`,
    start: 'Start',
    today: (n: number, max: number) => `Rounds with XP today: ${n} of ${max}`,
    rounds: (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'} finished`,
    next: 'Next kata (Enter)',
    label: (round: number) => `#${round}`,
  },

  cheat: {
    heading: 'Cheat sheet: commands you learned',
    empty: 'Finish a level to fill this list.',
  },

  game: {
    mission: 'Mission',
    target: 'Make the text look like this',
    thenWq: 'then save with :wq',
    lineMatches: 'line matches',
    lineDiffers: 'line is different',
    extraLines: (n: number) => `${plural(n, 'line', 'lines')} too many`,
    editGoal: 'Match the target, then go back to Normal mode',
    keys: 'Keys',
    keyLog: 'Key log',
    keyLogEmpty: 'No keys yet.',
    allowed: 'Allowed',
    seeAllowed: 'the Allowed list below',
    newLabel: 'new',
    restart: 'Restart (F2)',
    hint: 'Hint (F4)',
    hintLabel: (n: number): string => (n === 1 ? 'Hint:' : 'Command:'),
    hintCap: 'Using a hint means at most 2 stars this time.',
    stuck: 'Taking a while? F4 shows a hint (at most 2 stars this try), and F2 starts over.',
    levels: 'Levels',
    goalProgress: (done: number, total: number) => `Target ${Math.min(done + 1, total)} of ${total}`,
    stars3: (n: number) => `3 stars: ${keysText(n)} or fewer`,
    focusLost: 'Click the editor to keep playing.',
    blocked: (key: string, allowed: readonly string[]) => `${k(key)} is not used in this level. Try: ${allowed.join(' ')}`,
    blockedOther: (name: string) => `${name} is not used in this game.`,
    unknown: (key: string) => `${k(key)} does not start a command you can use here.`,
    exBlocked: (cmd: string, allowed: readonly string[]) =>
      allowed.length ? `${k(cmd)} is not used here. Try ${allowed.map((a) => k(a)).join(' ')}.` : `${k(cmd)} is not used here.`,
    insertKey: 'That key does not work here. Press Esc to go back to Normal mode.',
    wqNotYet: 'Not yet: the text does not match the target. Fix it, then :wq again.',
    arrows: 'Arrow keys are off here. Use h j k l instead.',
    modified: 'Shortcut keys are not used in this game.',
    ime: 'Your keyboard is in another input mode. Switch to English input to play.',
    mouse: 'The mouse does not move the cursor here. Use the keyboard.',
    done: 'Level complete!',
    ghost: 'Ghost',
    ghostHelp: (n: number) => `Shows where your best finish (${keysText(n)}) was after the same number of keys.`,
    ghostKeys: (n: number) => `ghost: ${keysText(n)}`,
  },

  result: {
    heading: 'Level complete',
    you: 'You',
    recommended: 'Recommended',
    shortest: 'Shortest',
    bestKnown: 'Best known',
    yours: 'yours',
    keys: keysText,
    starsLabel: (n: number) => `${n} of 3 stars`,
    coach: 'Path coach',
    replay: 'Replay (Space)',
    pause: 'Pause (Space)',
    retry: 'Retry (R)',
    next: 'Next level (Enter)',
    levels: 'Levels (L)',
    allDone: 'You finished every level!',
    home: 'Back to home (Enter)',
    nextTask: 'Next task (Enter)',
    practiceDone: 'Practice done. It will come back later to check it stuck.',
    practiceAgain: 'Practice saved. This one comes back tomorrow.',
    hintUsed: 'You used a hint, so this try counts as at most 2 stars.',
    nextStar: (stars: number, keys: number) => `Get ${stars} stars with ${keysText(keys)} or fewer.`,
    replayHint: 'Highlighted keys are the part the coach talks about.',
    whyLonger: (best: readonly Key[], why: string) => `A shorter path exists: ${k(best)}. ${why}`,
  },

  coach: {
    tip(tip: CoachTip): string {
      switch (tip.kind) {
        case 'beat':
          if (tip.isShortest) return `You beat the recommended path: ${tip.player} keys instead of ${tip.recommended}. That is the shortest possible with these commands!`;
          if (tip.newBest) return `New best known! You found a ${tip.player}-key path, shorter than any we knew.`;
          return `You beat the recommended path: ${tip.player} keys instead of ${tip.recommended}. Nice find!`;
        case 'matched':
          return tip.isShortest
            ? `Perfect! You matched the recommended path in ${keysText(tip.player)}, and no path is shorter.`
            : `Great! You matched the recommended path in ${keysText(tip.player)}.`;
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
          const did = `You pressed ${k(tip.key)} ${tip.count} times in a row.`;
          if (!tip.suggestion) return `${did} That deletes one letter at a time.`;
          const verb = tip.habit === 'repeatX' ? 'deletes the same text in' : 'gets there in';
          return `${did} ${k(tip.suggestion)} ${verb} ${keysText(tip.suggestion.length)}.`;
        }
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
      '{': 'jumps up to the previous empty line',
      '}': 'jumps down to the next empty line',
      '%': 'jumps to the matching bracket',
      '/': 'jumps to the text you type after it (then Enter)',
      n: 'jumps to the next match of your last search',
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
      ip: 'means the block of lines around the cursor',
      '.': 'repeats your last change',
      q: 'records keys into a register: `qa` starts, `q` stops',
      '@': 'plays the keys recorded in a register, for example `@a`; a number before it plays them that many times',
      '@@': 'plays the last macro again',
      ':wq': 'saves and quits (press Enter after it)',
      ':s': 'replaces text on the cursor line, `:s/old/new/`, or every match with g at the end',
      ':%s': 'replaces text on every line of the file, `:%s/old/new/g`',
      ':': 'opens the command line, for example `:wq` to save and quit',
    } as Record<string, string>,
    /** The technique the better path uses and the player did not, with what it does. */
    missed(names: readonly string[]): string {
      const label = (n: string) => (n === 'count' ? 'a number before a command' : k(n));
      const what = (n: string) => en.coach.command[n] ?? '';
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
      dInstead: 'In Normal mode, `d` with a motion deletes a lot at once.',
      xInstead: 'Press Esc first: in Normal mode, `x` deletes without leaving Insert mode habits behind.',
      oneByOne: 'Each `x` deletes one letter. Look for a command that removes the whole piece.',
    } satisfies Record<WhyCode, string>,
  },
};

export type Strings = typeof en;
