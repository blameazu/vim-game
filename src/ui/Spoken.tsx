/**
 * For screen readers only: says `text` when it changes. The status bar beside it is not a live region, because the
 * key count in it changes with every key, and reading that would drown what matters.
 */
export function Spoken({ text }: { text: string }) {
  return (
    <p className="visually-hidden" role="status" data-testid="spoken">
      {text}
    </p>
  );
}
