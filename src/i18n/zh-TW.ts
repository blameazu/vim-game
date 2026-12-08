import type { Key } from '../core/types';
import type { Strings } from './en';

const keysText = (n: number) => `${n} 鍵`;
const k = (keys: readonly Key[] | Key) => `\`${Array.isArray(keys) ? keys.join('') : keys}\``;
const starText = (stars: number) => `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;

/** Traditional Chinese. Command names and code stay in English. */
export const zhTW: Strings = {
  appTitle: 'Vim Path Coach',
  appTagline: '用更少的按鍵學會 Vim。',
  mobileNotice: '這個遊戲需要實體鍵盤，請用電腦玩。',
  loading: '載入中…',
  error: {
    heading: '發生錯誤',
    body: '你的進度已經存好了。重新整理頁面通常就能解決（可能剛裝好新版本）。',
    reload: '重新整理',
    home: '回首頁',
  },
  storageNotice: '這個瀏覽器無法儲存進度，但你還是可以玩。',

  chapters: {
    0: '生存',
    1: '基本移動',
    2: '字與行',
    3: '精準跳躍',
    4: '大範圍跳躍',
    5: '基本編輯',
    6: '動詞＋移動',
    7: '文字物件',
    8: '重複',
  } as Record<number, string>,

  select: {
    locked: '未解鎖',
    lockedHint: '先完成前一關。',
    challenge: '挑戰',
    practice: '練習',
    keysHelp: '用 Tab 在關卡之間移動，按 Enter 開始。',
    best: (n: number) => `最佳 ${keysText(n)}`,
    starsLabel: (n: number) => `3 顆星中的 ${n} 顆`,
    progress: '你的進度',
    export: '匯出',
    import: '匯入',
    reset: '重設',
    exported: '進度已存成檔案。',
    importBad: '這不是 Vim Path Coach 的進度檔。',
    importConfirm: '要用這個檔案取代目前的進度嗎？',
    importYes: '取代',
    importDone: '進度已匯入。',
    resetConfirm: '要刪除所有進度嗎？刪除後無法復原。',
    resetYes: '全部刪除',
    resetDone: '進度已刪除。',
    cancel: '取消',
    textSize: '文字大小',
    sizes: { s: '小', m: '中', l: '大' } as Record<'s' | 'm' | 'l', string>,
    language: '語言 Language',
    languages: { auto: '自動', en: 'English', 'zh-TW': '繁體中文' } as Record<'auto' | 'en' | 'zh-TW', string>,
  },

  home: {
    today: (date: string) => `今天（${date}，UTC）`,
    todayHelp: '每天 UTC 00:00（台灣時間早上 8 點）出兩題新題目，所有人都一樣。',
    nextIn: (h: number, m: number) => `下一題還有 ${h > 0 ? `${h} 小時 ` : ''}${m} 分鐘。`,
    continue: '繼續：',
    start: '開始：',
    tier: { beginner: '初學', advanced: '進階' } as Record<'beginner' | 'advanced', string>,
    dailyLocked: (chapter: string) => `完成「${chapter}」這一章後開放。`,
    dailyDone: (stars: number, keys: number) => `今天已完成：${starText(stars)} ${keysText(keys)}`,
    dailyOpen: '今天還沒玩',
    dailyPastDone: (stars: number, keys: number) => `已完成：${starText(stars)} ${keysText(keys)}`,
    dailyPastOpen: '還沒玩',
    dailyCounts: (week: number, run: number) => `這週完成了 ${week} / 7 天。${run >= 2 ? `已經連續 ${run} 天，很棒！` : ''}`,
    dailyCountsNone: '在當天解開每日題，就會記在這裡。',
    earlier: '之前的題目',
    earlierHelp: '錯過了哪一天？可以在這裡補玩。補玩不會算進完成天數，分享時會標明「replay」。',
    review: '複習',
    reviewEmpty: '目前沒有要複習的。多完成幾關，明天再來看看。',
    reviewItem: (cmd: string) => `練習 ${k(cmd)}`,
    reviewMissed: (cmd: string, n: number, title: string) =>
      `有 ${n} 次用 ${k(cmd)} 會更好，但你沒用。最近一次是在「${title}」。`,
    reviewDue: (days: number) =>
      `你${days === 0 ? '今天' : days === 1 ? '昨天' : ` ${days} 天前`}練習過這個。快速確認一下，記得更牢。`,
    reviewIn: (title: string) => `關卡：${title}`,
    tasks: '實際情境',
    tasksHelp: '日常會遇到的編輯，就像工作時會碰到的那些。',
    taskLocked: (chapter: string) => `先完成「${chapter}」這一章。`,
    stats: '統計',
    play: '開始',
  },

  modeLabel: {
    daily: (tier: string, replayOf: string | null) => `每日題 · ${tier} ·${replayOf ? ` 補玩 ${replayOf} ·` : ''}`,
    review: (cmd: string) => `複習 ${cmd} ·`,
    task: '實際情境 ·',
  },

  stats: {
    heading: '你的統計',
    back: '← 首頁',
    finished: (n: number) => `完成的遊玩次數：${n}`,
    summary: '進度',
    levels: (done: number, total: number) => `完成的關卡：${done} / ${total}`,
    stars: (got: number, total: number) => `星星：${got} / ${total}`,
    tasks: (done: number, total: number) => `完成的實際情境：${done} / ${total}`,
    dailies: (n: number) => `解開的每日題：${n}`,
    top: '最常用的指令',
    topEmpty: '還沒有完成的遊玩。',
    uses: (n: number) => `${n} 次`,
    trend: '最近 7 天',
    trendHelp: '效率：推薦解的鍵數除以你的鍵數（100% 代表和推薦解一樣短）。',
    plays: (n: number) => `玩了 ${n} 次`,
    noPlays: '沒有遊玩',
    practice: '接下來練習這些',
    practiceEmpty: '目前沒有特別需要加強的，繼續玩吧！',
    practiceWhy: (cmd: string, what: string) => `${k(cmd)} ${what}。`,
  },

  share: {
    heading: '分享你的成績',
    copy: '複製成績',
    copied: '已複製！可以貼到任何地方。',
    copyFailed: '無法複製。請自己選取上面的文字並複製。',
    note: '這段文字只有鍵數和星等，沒有你的走法，所以不會暴雷。',
  },

  growth: {
    heading: '道場',
    open: '道場',
    back: '← 首頁',
    monkLabel: (rank: number, belt: string) => `你的修行者：等級 ${rank}，${belt}`,
    rank: (n: number) => `等級 ${n}`,
    belts: {
      white: '白帶',
      yellow: '黃帶',
      orange: '橘帶',
      green: '綠帶',
      blue: '藍帶',
      purple: '紫帶',
      brown: '棕帶',
      black: '黑帶',
    } as Record<string, string>,
    toNext: (into: number, span: number) => `距離下一級：${into} / ${span} XP`,
    total: (n: number) => `總共 ${n} XP`,
    from: { levels: '關卡', tasks: '實際情境', dailies: '每日題', reviews: '複習' } as Record<'levels' | 'tasks' | 'dailies' | 'reviews', string>,
    xpHelp: 'XP 來自完成關卡（星星越多越多）、實際情境、每日題和複習。用同樣的星等重玩同一關不會再得到 XP。',
    stance: '按 i 換成 Insert 架勢，按 Esc 換回 Normal 架勢。在 Normal 架勢按 Esc 會回首頁。',
    stances: { normal: 'Normal 架勢', insert: 'Insert 架勢' } as Record<'normal' | 'insert', string>,
    map: '道場地圖',
    mapHelp: '用到推薦解需要的指令、而且沒有多按，熟練度就會成長。同一關一天只算一次，所以要在不同日子玩不同的關卡。數字是目前好的使用次數，以及下一顆星需要幾次。',
    areas: { garden: '移動之庭', bridge: '跳躍之橋', tower: '動詞之塔', pool: '物件之池' } as Record<string, string>,
    areaDone: (pct: number) => `熟練 ${pct}%`,
    mastery: (level: number) => `熟練度 ${level} / 5`,
    nextUse: (uses: number, next: number) => `${uses}/${next}`,
    mastered: '完全熟練',
    notLearned: '還沒學到',
    review: '需要複習',
    rewards: '獎勵',
    rewardsHelp: '只影響外觀：不會改變分數，也不能跳關。等級提升時會開放新的獎勵。',
    kinds: { gi: '道服顏色', dojo: '道場', cursor: '編輯器游標' } as Record<'gi' | 'dojo' | 'cursor', string>,
    names: {
      indigo: '靛藍', crimson: '緋紅', forest: '森綠', sky: '天藍', violet: '紫羅蘭', gold: '金', ink: '墨黑',
      night: '夜', dawn: '黎明', bamboo: '竹林', snow: '雪',
      classic: '經典', jade: '翡翠', ember: '餘燼',
    } as Record<string, string>,
    lockedAt: (rank: number) => `等級 ${rank} 開放`,
    terminal: '純終端機模式',
    terminalHelp: '隱藏所有角色美術。等級和獎勵都會保留。',
    gained: (xp: number) => `+${xp} XP`,
    noXp: '這次沒有新的 XP：這裡的 XP 已經拿過了。試著拿更多星星，或玩新的關卡。',
    rankUp: (rank: number, belt: string | null) => `升級了！你現在是等級 ${rank}${belt ? `，升上${belt}` : ''}。`,
    masteryUp: (cmd: string, level: number) => `${k(cmd)} 的熟練度到 ${level} 了。`,
  },

  cheat: {
    heading: '小抄：你學過的指令',
    empty: '完成一關後，這裡就會有內容。',
  },

  game: {
    mission: '任務',
    target: '讓文字變成這樣',
    thenWq: '然後用 :wq 存檔',
    lineMatches: '這行一樣',
    lineDiffers: '這行不一樣',
    extraLines: (n: number) => `多了 ${n} 行`,
    editGoal: '讓文字和目標一樣，再回到 Normal 模式',
    keys: '鍵數',
    keyLog: '按鍵紀錄',
    keyLogEmpty: '還沒有按鍵。',
    allowed: '可用指令',
    seeAllowed: '下面的可用指令清單',
    newLabel: '新',
    restart: '重來（F2）',
    hint: '提示（F4）',
    hintLabel: (n: number) => (n === 1 ? '提示：' : '指令：'),
    hintCap: '看了提示，這次最多 2 顆星。',
    stuck: '卡住了嗎？F4 會給提示（這次最多 2 顆星），F2 可以重來。',
    levels: '關卡',
    goalProgress: (done: number, total: number) => `目標 ${Math.min(done + 1, total)} / ${total}`,
    stars3: (n: number) => `3 顆星：${keysText(n)}以內`,
    focusLost: '點一下編輯器就能繼續玩。',
    blocked: (key: string, allowed: readonly string[]) => `這一關不用 ${k(key)}。試試：${allowed.join(' ')}`,
    blockedOther: (name: string) => `這個遊戲不用 ${name}。`,
    unknown: (key: string) => `${k(key)} 不是這裡能用的指令開頭。`,
    exBlocked: (cmd: string, allowed: readonly string[]) =>
      allowed.length ? `這裡不用 ${k(cmd)}。試試 ${allowed.map((a) => k(a)).join(' ')}。` : `這裡不用 ${k(cmd)}。`,
    insertKey: '這個鍵在這裡沒有作用。按 Esc 回到 Normal 模式。',
    wqNotYet: '還不行：文字和目標不一樣。改好後再 :wq 一次。',
    arrows: '這裡不能用方向鍵，請用 h j k l。',
    modified: '這個遊戲不用快捷鍵。',
    ime: '你的鍵盤在其他輸入法。請切換成英文輸入再玩。',
    mouse: '這裡不能用滑鼠移動游標，請用鍵盤。',
    done: '過關！',
  },

  result: {
    heading: '過關',
    you: '你',
    recommended: '推薦解',
    shortest: '最短解',
    bestKnown: '已知最佳',
    yours: '你的',
    keys: keysText,
    starsLabel: (n: number) => `3 顆星中的 ${n} 顆`,
    coach: '路徑教練',
    replay: '重播（空白鍵）',
    pause: '暫停（空白鍵）',
    retry: '再玩一次（R）',
    next: '下一關（Enter）',
    levels: '關卡（L）',
    allDone: '你完成所有關卡了！',
    home: '回首頁（Enter）',
    nextTask: '下一個情境（Enter）',
    practiceDone: '練習完成。之後還會再出現，確認你記住了。',
    practiceAgain: '練習已記錄。這題明天會再出現。',
    hintUsed: '你看了提示，所以這次最多 2 顆星。',
    nextStar: (stars: number, keys: number) => `用 ${keysText(keys)}以內就能拿到 ${stars} 顆星。`,
    replayHint: '標示出來的按鍵，就是教練在說的那一段。',
    whyLonger: (best: readonly Key[], why: string) => `有更短的走法：${k(best)}。${why}`,
  },

  coach: {
    tip(tip) {
      switch (tip.kind) {
        case 'beat':
          if (tip.isShortest) return `你比推薦解更短：${tip.player} 鍵，推薦解是 ${tip.recommended} 鍵。這是用這些指令能做到的最短走法！`;
          if (tip.newBest) return `新的已知最佳！你找到 ${tip.player} 鍵的走法，比我們知道的都短。`;
          return `你比推薦解更短：${tip.player} 鍵，推薦解是 ${tip.recommended} 鍵。很厲害！`;
        case 'matched':
          return tip.isShortest
            ? `完美！你用 ${keysText(tip.player)}，和推薦解一樣，而且沒有更短的走法。`
            : `很好！你用 ${keysText(tip.player)}，和推薦解一樣。`;
        case 'segment': {
          const better = `${k(tip.betterKeys)} 只要 ${keysText(tip.betterKeys.length)}。`;
          if (tip.pattern === 'repeat' && tip.repeatKey)
            return `為了到目標 ${tip.goal}，你連按了 ${tip.repeatCount} 次 ${k(tip.repeatKey)}。${better}`;
          if (tip.pattern === 'backtrack')
            return `為了到目標 ${tip.goal}，你走過頭又走回來（${keysText(tip.playerKeys.length)}）。${better}`;
          return `為了到目標 ${tip.goal}，你用了 ${keysText(tip.playerKeys.length)}（${k(tip.playerKeys)}）。${better}`;
        }
        case 'habit': {
          if (tip.habit === 'insertBackspace') return `你在 Insert 模式按了 ${tip.count} 次 Backspace。`;
          const did = `你連按了 ${tip.count} 次 ${k(tip.key)}。`;
          if (!tip.suggestion) return `${did}這樣一次只刪一個字母。`;
          const verb = tip.habit === 'repeatX' ? '刪掉同樣的文字只要' : '到同一個地方只要';
          return `${did}${k(tip.suggestion)} ${verb} ${keysText(tip.suggestion.length)}。`;
        }
        case 'compare':
          return `你用了 ${tip.player} 鍵。推薦解用 ${tip.recommended} 鍵：${k(tip.betterKeys)}。`;
      }
    },
    command: {
      h: '往左移一個字母',
      j: '往下移一行',
      k: '往上移一行',
      l: '往右移一個字母',
      w: '跳到下一個字的開頭',
      b: '往回跳到一個字的開頭',
      e: '跳到字的結尾',
      '0': '到這行的最前面',
      '^': '到這行的第一個字母，跳過空白',
      $: '到這行的結尾',
      f: '往右跳到你接著輸入的字母',
      F: '往左跳到你接著輸入的字母',
      t: '停在你接著輸入的字母前面',
      T: '往左，停在你接著輸入的字母後面',
      ';': '往同一個方向重複上一次的 `f` 或 `t`',
      ',': '往回重複上一次的 `f` 或 `t`',
      count: '會重複指令，所以 `3w` 等於按三次 `w`',
      gg: '到第一行',
      G: '到最後一行',
      '{': '往上跳到前一個空行',
      '}': '往下跳到下一個空行',
      '%': '跳到配對的括號',
      '/': '跳到你接著輸入的文字（再按 Enter）',
      n: '跳到上一次搜尋的下一個符合位置',
      i: '在游標前開始輸入',
      a: '在游標後開始輸入',
      A: '在行尾開始輸入，不管游標在哪裡',
      o: '在下面開新的一行並開始輸入',
      O: '在上面開新的一行並開始輸入',
      x: '刪掉游標下的字母',
      r: '把一個字母換成你接著輸入的字母，並留在 Normal 模式',
      u: '復原上一個變更',
      dd: '刪掉整行',
      d: '刪掉後面那個移動經過的所有內容',
      c: '刪掉後面那個移動經過的內容，然後開始輸入',
      y: '複製後面那個移動經過的內容',
      yy: '複製整行',
      p: '貼在游標後面，整行的話貼在下面',
      P: '貼在游標前面，整行的話貼在上面',
      iw: '代表游標下的字，從字裡任何一個字母都可以',
      aw: '代表一個字加上旁邊的一個空白',
      'i"': '代表游標周圍引號裡的文字',
      'i(': '代表游標周圍括號裡的文字',
      ip: '代表游標周圍的那一段行',
      '.': '重複你上一個變更',
      ':': '打開命令列，例如用 `:wq` 存檔並離開',
    } as Record<string, string>,
    missed(names) {
      const label = (n: string) => (n === 'count' ? '在指令前加數字' : k(n));
      const what = (n: string) => zhTW.coach.command[n] ?? '';
      if (names.length === 1) return `你沒有用 ${label(names[0]!)}，它會${what(names[0]!)}。`;
      const sentences = names.map((n) => `${label(n)} 會${what(n)}。`);
      return `你沒有用 ${names.map(label).join(' 或 ')}。${sentences.join('')}`;
    },
    why: {
      w: '`w` 一次跳過一整個字。',
      b: '`b` 一次往回跳過一整個字。',
      e: '`e` 剛好停在一個字的最後一個字母。',
      dollar: '`$` 一鍵就到行尾，不管有多遠。',
      zero: '`0` 一鍵就到行首。',
      caret: '`^` 到這行的第一個字母，跳過空白。',
      sticky: '按 `$` 之後，`j` 和 `k` 會停在每一行的結尾，即使每行長度不同。',
      wrapW: '在行尾時，`w` 會繼續跳到下一行的第一個字。',
      direct: '每一鍵都應該讓你更接近目標。移動前先規劃路線。',
      find: '`f` 加一個字母，會直接跳到這行的那個字母。',
      till: '`t` 加一個字母，會停在那個字母前面。',
      repeatFind: '`;` 重複上一次的 `f` 或 `t`，不用再打一次字母。',
      repeatFindBack: '`,` 往回重複上一次的 `f` 或 `t`，不用再打字母就能走回去。',
      count: '在指令前加數字會重複它，所以 `5j` 是 2 鍵而不是 5 鍵。',
      fileEdge: '`gg` 和 `G` 一次就跳到第一行和最後一行。',
      paragraph: '`{` 和 `}` 會跳過一整段，到下一個空行。',
      percent: '`%` 跳到配對的括號。',
      search: '`/` 會跳到你輸入的文字，檔案裡哪裡都可以。',
      deleteOp: '`d` 加一個移動，會刪掉移動經過的所有內容。',
      changeOp: '`c` 加一個移動，一次就刪除並開始輸入。',
      textObject: '像 `iw` 和 `i"` 這樣的文字物件，從裡面任何地方都能用，不需要先移動。',
      dot: '`.` 一鍵就重複你上一個變更。',
      cInstead: '下次先離開 Insert 模式，用 `c` 加移動：一次就刪除並開始輸入。',
      dInstead: '在 Normal 模式，`d` 加移動可以一次刪掉很多。',
      xInstead: '先按 Esc：在 Normal 模式用 `x` 刪除，不要停在 Insert 模式的習慣裡。',
      oneByOne: '每個 `x` 只刪一個字母。找找看能一次刪掉整塊的指令。',
    },
  },
};
