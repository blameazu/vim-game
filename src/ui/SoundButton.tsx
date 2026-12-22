import { strings } from '../i18n';
import { sfx, toggledSound, useSoundPref } from './sound';

/** Sound on/off in the page header while playing. It never takes focus from the editor. */
export function SoundButton() {
  const [pref, setPref] = useSoundPref();
  const on = pref !== 'off';
  return (
    <button
      type="button"
      className="btn btn-quiet sound-button"
      aria-pressed={on}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        setPref(toggledSound(pref));
        // After the setting has landed: a sample, so "on" is heard at once.
        if (!on) window.setTimeout(() => sfx.hit(0), 50);
      }}
      data-testid="sound-button"
    >
      ♪ {on ? strings.sound.on : strings.sound.off}
    </button>
  );
}
