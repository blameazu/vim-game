import type { Round } from '../../core/endless';
import type { Level } from '../../core/types';

/** What a problem report names as the level: endless practice, with the last round in `shown`. */
export const REPORT_LEVEL: Level = { kind: 'move', id: 'endless', version: 1, chapter: 0, title: { en: 'Endless practice', 'zh-TW': '無限練習' }, intro: [], newCommands: [], text: [], start: { line: 0, ch: 0 }, goals: [], allowed: [], recommended: { keys: [], reason: { en: '' } }, best: { keys: [], proven: true }, hints: [{ en: '' }, { en: '' }] };

/** The last round as a report shows it, on one line: the move, start, goal, shortest path and the text (lines split by |). */
export const shownOf = (r: Round) =>
  `last round: ${r.target ? 'edit' : 'move'} ${r.focus}, start ${r.start.line + 1}:${r.start.ch + 1}${r.target ? '' : `, target ${r.goal.line + 1}:${r.goal.ch + 1}`}, shortest \`${r.best.join('')}\`, text \`${r.text.join(' | ')}\`${r.target ? `, to make \`${r.target.join(' | ')}\`` : ''}`;
