import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { needsKeyboard, onKeyboardFound } from '../core/device';
import { strings } from '../i18n';
import { here, siteUrl } from './address';

const t = strings.touch;

export const useNeedsKeyboard = (): boolean => useSyncExternalStore(onKeyboardFound, needsKeyboard);

export interface KeyboardNoteProps {
  /** A friend's speed on the daily set this link leads to. */
  vs?: number | undefined;
  /** What becomes of the progress made so far, for those who have some. */
  progress?: string | undefined;
  /** An editor is under it: once a key is pressed, keep the height, so that nothing moves while playing. */
  hold?: boolean;
  /** What can be done here without a keyboard. */
  children?: ReactNode;
}

/**
 * On a touch screen without a keyboard: why the game needs one, and a way to carry this page to a computer.
 * Give it the page as `key`: once a real key is pressed it says so, and the next page comes without it.
 */
export function KeyboardNote({ vs, progress, hold = false, children }: KeyboardNoteProps) {
  const needed = useNeedsKeyboard();
  const [shown] = useState(needed);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  if (!shown) return null;

  const { path, search } = here();
  const address = siteUrl() + path + search;
  const canShare = typeof navigator.share === 'function';
  const send = async () => {
    if (canShare) {
      try {
        await navigator.share({ title: strings.appTitle, url: address });
        return;
      } catch (e) {
        // Closed without choosing.
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(address);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <section className={needed ? 'keyboard-note' : 'keyboard-note keyboard-note-ok'} aria-label={t.title} data-testid="keyboard-note">
      {(needed || hold) && (
        <div className={needed ? undefined : 'keyboard-note-done'} inert={!needed}>
          <h2>{vs ? t.friend(vs) : t.title}</h2>
          <p>{t.why}</p>
          {progress && <p className="dim small">{progress}</p>}
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => void send()} data-testid="keyboard-note-send">
              {canShare ? t.send : t.copy}
            </button>
            <span role="status" className="small">
              {status === 'copied' ? t.copied : status === 'failed' ? t.copyFailed : ''}
            </span>
          </div>
          <p className="keyboard-note-address dim small">{address.replace(/^https?:\/\//, '')}</p>
          {children}
        </div>
      )}
      <p className="keyboard-note-found" role="status">
        {needed ? '' : `✓ ${t.found}`}
      </p>
    </section>
  );
}
