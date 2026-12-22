import { createRoot } from 'react-dom/client';
import { GameScreen } from './ui/GameScreen';
import type { Level, PlayRecord } from './core/types';
import './styles.css';
const w = window as any;
const st = window.setTimeout.bind(window);
w.setTimeout = (f: any, ms?: number, ...a: any[]) => st(f, ms === 600 ? 0 : ms, ...a);
const root = createRoot(document.getElementById('host')!);
let n = 0;
let rec: PlayRecord | null = null;
const tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(0); c.port2.postMessage(0); });
w.mount = async (level: Level) => {
  rec = null;
  const k = ++n;
  root.render(<GameScreen key={k} level={level} levelLabel="x" onComplete={(r) => { rec = r; }} onAbandon={(r) => { if (!rec) rec = r; }} onRestart={() => {}} onExit={() => {}} />);
  const old = w.__gameView;
  while (w.__gameView === old) await tick();
};
const NAMES: Record<string, [string, number]> = { '<Esc>': ['Escape', 27], '<CR>': ['Enter', 13], '<BS>': ['Backspace', 8], '<Space>': [' ', 32] };
w.press = (key: string) => {
  const [name, code] = NAMES[key] ?? [key, 0];
  const t = document.activeElement as any;
  const mk = (type: string) => { const e = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true }); Object.defineProperty(e, 'keyCode', { get: () => code }); return e; };
  const go = t.dispatchEvent(mk('keydown'));
  if (go) {
    if (t.tagName === 'INPUT') {
      if (key === '<BS>') { if (t.value) t.value = t.value.slice(0, -1); }
      else if (name.length === 1) t.value += name;
      t.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (key === '<BS>') document.execCommand('delete');
    else if (key === '<CR>') document.execCommand('insertParagraph');
    else if (name.length === 1) document.execCommand('insertText', false, name);
  }
  (document.activeElement as any).dispatchEvent(mk('keyup'));
};
w.st = () => {
  const v = w.__gameView, cm = v.cm, h = v.state.selection.main.head, l = v.state.doc.lineAt(h), vim = cm.state.vim;
  const p = cm.state.dialog?.querySelector('input');
  return { text: v.state.doc.toString().split('\n'), cursor: { line: l.number - 1, ch: h - l.from }, mode: p ? 'prompt' : vim.insertMode ? 'insert' : vim.visualMode ? (vim.visualLine ? 'visual line' : 'visual') : 'normal', prompt: p?.value };
};
w.run = async (level: Level, keys: string[]) => {
  await w.mount(level);
  const states = [w.st()];
  let i = 0;
  for (const k of keys) { const ins = w.st().mode === 'insert'; try { w.press(k); } catch (e: any) { return { err: String(e.stack).slice(0,700), at: i }; } if (ins) await tick(); i++; states.push(w.st()); if (i % 8 === 0) await tick(); }
  await tick(); await tick(); await new Promise((r) => st(r, 0));await tick();
  const goal = document.querySelector('[data-testid=goal-progress]')!.textContent;
  const cnt = document.querySelector('[data-testid=key-count]')!.textContent;
  root.render(null); await tick(); await new Promise((r) => st(r, 0));
  for (let j = 0; j < 20 && !rec; j++) await tick();
  return { states, goal, cnt, keys: rec?.keys.map((x) => x.key) ?? [], completed: rec?.completed ?? false };
};
document.title = 'fuzz ready';
import { recordFrames } from './editor/engine';
w.rec = (l: any, keys: string[]) => { try { return recordFrames({ text: l.text, start: l.start, editable: true, ...(l.undoFrom ? { undoFrom: l.undoFrom } : {}) }, keys); } catch (e) { return String(e); } };
