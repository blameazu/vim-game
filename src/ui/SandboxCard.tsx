import { strings } from '../i18n';

const t = strings.sandbox;

/** Home entry for free practice. Opens once the player has finished a level. */
export function SandboxCard({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  return (
    <section className="side-block" aria-labelledby="sandbox-h" data-testid="sandbox">
      <h2 id="sandbox-h" className="panel-title">
        {t.heading}
      </h2>
      <p className="dim small">{open ? t.help : t.locked}</p>
      <button type="button" className="btn" disabled={!open} onClick={onOpen} data-testid="sandbox-open">
        {t.open}
      </button>
    </section>
  );
}
