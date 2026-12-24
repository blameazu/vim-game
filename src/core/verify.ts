import { lineCommand } from './lineCommand';
import { afterConfirm, CommandGate, exName, isVisual, modeAfter, modeAfterPrompt, parseNormal, SELECTED, visualKind, type GateMode } from './commands';
import { simulate } from './motions';
import { goalProgress } from './goals';
import type { Key, Level } from './types';

/**
 * Checks that a finished play could really have happened, for the leaderboard
 * server. Movement levels are replayed with the motion model (compared with the
 * editor in e2e/motions.spec.ts). Editing levels would need the editor itself,
 * so they only get the command check and stay "unverified".
 */

/** Feed keys through the gate, tracking the mode the way the editor would (approximately). */
export function gateAccepts(level: Level, keys: readonly Key[]): string | null {
  const gate = new CommandGate(level.allowed);
  let mode: GateMode = 'normal';
  let pending: Key[] = [];
  let promptText = '';
  let promptKind: ':' | '/' = ':';
  /** The mode and command that opened the prompt. */
  let before: GateMode = 'normal';
  let opener: string[] = [];
  let recording = false;
  /** The Visual mode used last, which gv goes back to. */
  let lastVisual: GateMode | null = null;
  /** Ctrl-r was pressed in Insert mode. */
  let pasting = false;
  /** Something was searched for, so gn can select it. */
  let searched = false;
  /** Insert mode came from a command that may have found nothing (ci" with no quotes). Vim is in Normal mode then. */
  let doubt = false;
  for (const k of keys) {
    // Which answer was the last one cannot be told from the keys: any other key goes on in Normal mode.
    if (mode === 'confirm' && !afterConfirm(k)) mode = 'normal';
    let r = gate.feed(k, mode, pending.length === 0, mode === 'prompt' ? { kind: promptKind, text: promptText } : undefined);
    if (!r.ok && mode === 'insert' && doubt) {
      mode = 'normal';
      r = gate.feed(k, mode);
    }
    if (!r.ok) return `${k}: ${r.reason}`;
    if (mode === 'insert') {
      // Esc after Ctrl-r only gives up the paste.
      if (k === '<Esc>' && !pasting) mode = 'normal';
      pasting = k === '<C-r>';
      continue;
    }
    if (mode === 'confirm') {
      mode = afterConfirm(k)!;
      continue;
    }
    if (mode === 'prompt') {
      // Backspace on an empty prompt closes it, like Esc.
      // :s and :g look for something too, and gn takes the last thing looked for.
      if (k === '<CR>' && promptText !== '' && (promptKind === '/' || (/^:.*[sgv]\b/.test(exName(promptText)) || ['s', 'g', 'g!', 'v'].includes(lineCommand(promptText)?.verb ?? '')))) searched = true;
      if (k === '<CR>' || k === '<Esc>' || (k === '<BS>' && promptText === '')) mode = modeAfterPrompt(before, promptKind === ':' ? [exName(promptText)] : opener, k === '<CR>');
      else if (k === '<BS>') promptText = promptText.slice(0, -1);
      else promptText += k === '<Space>' ? ' ' : k;
      continue;
    }
    pending = [...pending, k];
    const p = parseNormal(pending, recording, visualKind(mode));
    if (p.status === 'pending') continue;
    pending = [];
    if (p.status === 'invalid') return `${k}: invalid`;
    const last = p.parts.at(-1)!;
    if (last === 'q') recording = !recording;
    before = mode;
    if (last === '*' || last === '#') searched = true;
    // gn with nothing searched for yet does nothing, nor does gv with nothing selected yet.
    if ((last !== 'gn' || searched) && (last !== 'gv' || lastVisual)) mode = modeAfter(mode, p.parts, lastVisual ?? 'visual');
    if (isVisual(mode)) lastVisual = mode;
    doubt = p.parts.includes('c');
    if (last === ':' || last === '/' || last === '?') {
      promptKind = last === ':' ? ':' : '/';
      promptText = last === ':' && isVisual(before) ? SELECTED : '';
      opener = p.parts;
    }
  }
  return null;
}

/** Longest key list the server takes for one play. */
export const MAX_SCORE_KEYS = 600;
const KEY = /^(<[A-Za-z0-9-]{1,10}>|[\s\S])$/u;

export type ScoreCheck = 'verified' | 'unverified' | 'rejected';

export function checkScore(level: Level, keys: readonly Key[]): ScoreCheck {
  if (keys.length === 0 || keys.length > MAX_SCORE_KEYS || !keys.every((k) => typeof k === 'string' && KEY.test(k))) return 'rejected';
  if (gateAccepts(level, keys) !== null) return 'rejected';
  if (level.kind === 'edit') return 'unverified';
  // Every goal in order, and the last key is the one that reaches the last goal (the game stops there).
  const progress = goalProgress(level, simulate(level.text, level.start, keys));
  const goals = level.goals.length;
  return progress[keys.length] === goals && progress[keys.length - 1]! < goals ? 'verified' : 'rejected';
}
