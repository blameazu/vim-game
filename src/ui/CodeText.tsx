import { codeParts } from '../core/codeText';

/** Render text with `backtick` spans as <code>. */
export function CodeText({ text }: { text: string }) {
  return (
    <>
      {codeParts(text).map((p, i) => (i % 2 === 1 ? <code key={i}>{p}</code> : <span key={i}>{p}</span>))}
    </>
  );
}
