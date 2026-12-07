/**
 * Test-only page (harness.html, not part of the build). Runs key sequences
 * through the real codemirror-vim editor (the same engine the game uses).
 */
import type { Key, Pos } from '../core/types';
import { recordFrames, type EngineSetup } from './engine';

interface Case {
  text: string[];
  start: Pos;
  keys: Key[];
}

const w = window as unknown as Record<string, unknown>;
w.runCases = (cs: Case[]) =>
  cs.map((c) => recordFrames({ text: c.text, start: c.start, editable: false }, c.keys).slice(1).map((f) => f.cursor));
w.record = (setup: EngineSetup, keys: Key[]) => recordFrames(setup, keys);
document.title = 'harness ready';
