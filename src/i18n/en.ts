import type { CoachTip, WhyCode } from '../core/coach';
import type { Key } from '../core/types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const k = (keys: readonly Key[] | Key) => `\`${Array.isArray(keys) ? keys.join('') : keys}\``;

/** All interface text. Add another locale by copying this object's shape. */
export const en = {
  appTitle: 'Vim Path Coach',
  appTagline: 'Learn to move in Vim with fewer keys.',
  mobileNotice: 'This game needs a physical keyboard. Please play on a computer.',
  storageNotice: 'Progress cannot be saved in this browser. You can still play.',

  select: {
    heading: 'Levels',
    locked: 'Locked',
    lockedHint: 'Finish the previous level first.',
    play: 'Play',
    keysHelp: 'Use Tab to move between levels, Enter to start.',
    best: (keys: number) => `best ${plural(keys, 'key', 'keys')}`,
    starsLabel: (n: number) => `${n} of 3 stars`,
  },

  game: {
    mission: 'Mission',
    targetsLabel: 'Targets',
    mode: 'Mode',
    keys: 'Keys',
    keyLog: 'Key log',
    keyLogEmpty: 'No keys yet.',
    allowed: 'Allowed',
    newLabel: 'new',
    restart: 'Restart (F2)',
    levels: 'Levels',
    goalProgress: (done: number, total: number) => `Target ${Math.min(done + 1, total)} of ${total}`,
    stars3: (n: number) => `3 stars: ${plural(n, 'key', 'keys')} or fewer`,
    focusLost: 'Click the editor to keep playing.',
    blocked: (key: string, allowed: readonly string[]) =>
      `${k(key)} is not used in this level. Try: ${allowed.join(' ')}`,
    blockedOther: (name: string, allowed: readonly string[]) =>
      `${name} is not used in this level. Try: ${allowed.join(' ')}`,
    arrows: 'Arrow keys are off here. Use h j k l instead.',
    modified: 'Shortcut keys are not used in this game.',
    ime: 'Your keyboard is in another input mode. Switch to English input to play.',
    mouse: 'The mouse does not move the cursor here. Use the keyboard.',
    done: 'Level complete!',
  },

  result: {
    heading: 'Level complete',
    you: 'You',
    recommended: 'Recommended',
    shortest: 'Shortest',
    keys: (n: number) => plural(n, 'key', 'keys'),
    starsLabel: (n: number) => `${n} of 3 stars`,
    coach: 'Path coach',
    why: 'Why the recommended path?',
    replay: 'Replay (Space)',
    pause: 'Pause (Space)',
    retry: 'Retry (R)',
    next: 'Next level (Enter)',
    levels: 'Levels (L)',
    allDone: 'You finished every level in this prototype!',
    nextStar: (stars: number, keys: number) => `Get ${stars} stars with ${plural(keys, 'key', 'keys')} or fewer.`,
    replayHint: 'Highlighted keys are the part the coach talks about.',
  },

  coach: {
    tip(tip: CoachTip): string {
      switch (tip.kind) {
        case 'beat':
          return tip.isShortest
            ? `You beat the recommended path: ${tip.player} keys instead of ${tip.recommended}. That is the shortest possible with these commands!`
            : `You beat the recommended path: ${tip.player} keys instead of ${tip.recommended}. Nice find!`;
        case 'matched':
          return tip.isShortest
            ? `Perfect! You matched the recommended path in ${plural(tip.player, 'key', 'keys')}, and no path is shorter.`
            : `Great! You matched the recommended path in ${plural(tip.player, 'key', 'keys')}.`;
        case 'improve': {
          const better = `${k(tip.betterKeys)} gets there in ${plural(tip.betterKeys.length, 'key', 'keys')}.`;
          if (tip.pattern === 'repeat' && tip.repeatKey)
            return `To reach target ${tip.goal}, you pressed ${k(tip.repeatKey)} ${tip.repeatCount} times in a row. ${better}`;
          if (tip.pattern === 'backtrack')
            return `To reach target ${tip.goal}, you went past it and came back (${plural(tip.playerKeys.length, 'key', 'keys')}). ${better}`;
          return `To reach target ${tip.goal}, you used ${plural(tip.playerKeys.length, 'key', 'keys')} (${k(tip.playerKeys)}). ${better}`;
        }
      }
    },
    why: {
      w: '`w` jumps over a whole word at once.',
      b: '`b` jumps back over a whole word at once.',
      e: '`e` lands right on the last letter of a word.',
      dollar: '`$` goes to the end of the line in one key, however far it is.',
      zero: '`0` goes to the start of the line in one key.',
      sticky: 'After `$`, `j` and `k` stay at the end of each line, even when the lines have different lengths.',
      wrapW: 'At the end of a line, `w` goes on to the first word of the next line.',
      direct: 'Each key should bring you closer. Plan the route before you move.',
    } satisfies Record<WhyCode, string>,
  },
};

export type Strings = typeof en;
