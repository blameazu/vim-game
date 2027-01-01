import { asCode } from '../../core/codeText';
import { say, strings } from '../../i18n';
import { label } from '../endless/shared';
import { ROAD_STEPS, SKIP_COST } from '../../core/dusk';

const keys = (n: number) => `${n} ${n === 1 ? 'key' : 'keys'}`;
const s1 = (ms: number) => (Math.abs(ms) >= 9950 ? String(Math.round(ms / 1000)) : (ms / 1000).toFixed(1));

/** What a run before dark says. Only this page needs it, so it stays with the page (stage 154). */
export const t = {
  title: strings.dusk.title,
  steps: (n: number) => say(`${n} ${n === 1 ? 'step' : 'steps'}`, `${n} 步`),
  best: (n: number) => say(`farthest ${n}`, `最遠 ${n}`),
  light: (s: number) => say(`☀ ${s} s`, `☀ ${s} 秒`),
  /** The first camp, before a run. */
  start: say('Which way?', '走哪條路？'),
  camp: (n: number) => say(`Camp ${n}`, `營地 ${n}`),
  rules: say(
    `Each target you finish is one step and brings back some light (☀). Light runs out all the time, and the run ends when it is gone. Extra keys earn you less light, and later roads give less too. Every ${ROAD_STEPS} steps there is a camp, where time stops.`,
    `每完成一個目標就前進一步，天光（☀）也會多一點。天光一直在減少，用完這一趟就結束。多按了鍵，拿到的天光就少；越後面的路，給的也越少。每 ${ROAD_STEPS} 步有一個營地，在那裡時間會停。`,
  ),
  giftWhy: say('The road you know less well gives more light.', '兩條路裡，你比較不熟的那條給的天光多。'),
  choose: say('`h` and `l` choose, Enter goes.', '`h` `l` 選路，Enter 出發。'),
  kind: { move: say('Move to the target', '走到目標'), edit: say('Fix the text', '改好文字') },
  gift: (ms: number) => say(`☀ +${ms / 1000} s`, `☀ +${ms / 1000} 秒`),
  road: say('Useful on this road:', '這條路用得到：'),
  waiting: say('Time starts on your first key.', '按下第一個鍵，時間才開始走。'),
  skip: say(`New target, ☀ −${SKIP_COST / 1000} s (F2)`, `換一題，☀ −${SKIP_COST / 1000} 秒（F2）`),
  skipped: (ms: number) => say(`New target. ☀ −${ms / 1000} s`, `換了一題。☀ −${ms / 1000} 秒`),
  gained: (ms: number) => `☀ +${s1(ms)}${say(' s', ' 秒')}`,
  clean: (n: number) => say(`✓ ${keys(n)}.`, `✓ ${n} 鍵。`),
  longer: (used: number, best: string, n: number) => say(`You used ${keys(used)}. ${asCode(best)} takes ${n}.`, `你用了 ${used} 鍵，${asCode(best)} 只要 ${n} 鍵。`),
  roadClean: say('Not one key too many on that road.', '剛才那條路一鍵都沒多按。'),
  lostKeys: (c: string, times: number, extra: number) =>
    say(
      `${c === 'count' ? 'With a number first (like `3w`)' : `With ${asCode(label(c))}`}, ${times} ${times === 1 ? 'target takes' : 'targets take'} ${keys(extra)} fewer.`,
      `${c === 'count' ? '前面加數字（例如 `3w`）' : `用 ${asCode(label(c))} `}的話，${times} 個目標可以少按 ${extra} 鍵。`,
    ),
  shortcut: say(`There is plenty of light left, so you take a shortcut: ${ROAD_STEPS} steps ahead at once.`, `天還很亮，直接抄近路，一口氣前進 ${ROAD_STEPS} 步。`),
  lostExample: (mine: string, better: string, times: number) =>
    say(`${times === 1 ? 'There' : 'At one of them'} you pressed ${asCode(mine)}. ${asCode(better)} is enough.`, `${times === 1 ? '那時' : '其中一次'}你按了 ${asCode(mine)}，其實按 ${asCode(better)} 就夠了。`),
  slow: (c: string, ms: number) => say(`No key too many. ${asCode(c)} took you longest: ${s1(ms)} s a key.`, `一鍵都沒多按。${asCode(c)} 花最久：每鍵 ${s1(ms)} 秒。`),
  nextTime: (c: string) => say(`The next run starts with a road for ${asCode(c)}.`, `下一趟的第一個路口會有練 ${asCode(c)} 的路。`),
  over: (n: number) => say(`It got dark after ${n} ${n === 1 ? 'step' : 'steps'}`, `走了 ${n} 步，天黑了`),
  overNone: say('Dark before the first step', '還沒走出第一步，天就黑了'),
  record: (before: number) => say(`Your farthest yet (before: ${before}).`, `這是你走得最遠的一次（之前 ${before} 步）。`),
  toBest: (n: number) => say(`${n} ${n === 1 ? 'step' : 'steps'} short of your farthest.`, `離你最遠的紀錄還差 ${n} 步。`),
  asFar: say('As far as your farthest run.', '和你最遠的一次一樣遠。'),
  lastOne: (best: string) => say(`For the last target, you could press ${asCode(best)}.`, `最後這一題可以按 ${asCode(best)}。`),
  again: say('Again (Enter)', '再來一次（Enter）'),
  stop: say('Stop here', '先到這裡'),
  noStore: strings.endless.noStore,
  paused: say('Time has stopped. Click here or press Esc to go on.', '時間停住了。點一下這裡，或按 Esc 繼續。'),
};
