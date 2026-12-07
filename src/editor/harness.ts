/**
 * Test-only page (harness.html, not part of the build). Runs key sequences
 * through the real codemirror-vim editor so Playwright can compare the
 * results with the pure motion model.
 */
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { Vim, getCM, vim } from '@replit/codemirror-vim';
import { patchVim } from './vimSetup';

interface Case {
  text: string[];
  start: { line: number; ch: number };
  keys: string[];
}

function runCase(c: Case): { line: number; ch: number; head: { line: number; ch: number } }[] {
  patchVim();
  const host = document.getElementById('host')!;
  let offset = 0;
  for (let i = 0; i < c.start.line; i++) offset += c.text[i]!.length + 1;
  offset += c.start.ch;
  const view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: c.text.join('\n'),
      selection: { anchor: offset },
      extensions: [vim(), EditorState.readOnly.of(true)],
    }),
  });
  const cm = getCM(view)!;
  const out: { line: number; ch: number; head: { line: number; ch: number } }[] = [];
  for (const k of c.keys) {
    Vim.handleKey(cm, k, 'user');
    const cur = cm.getCursor();
    const h = view.state.selection.main.head;
    const line = view.state.doc.lineAt(h);
    out.push({ line: cur.line, ch: cur.ch, head: { line: line.number - 1, ch: h - line.from } });
  }
  view.destroy();
  return out;
}

(window as unknown as { runCases: (cs: Case[]) => unknown }).runCases = (cs: Case[]) => cs.map(runCase);
document.title = 'harness ready';
