import { say } from '../i18n';
import { pageStrings } from '../i18n/pages';

/** When to reach for a command, to go after what it does ('' for the first ones, like `h`). Not for the home screen: its text loads with the pages. */
export function whenToUse(keys: string): string {
  const when = pageStrings.coach.when[keys];
  return when ? say(`when ${when}`, /[\w`]$/.test(when) ? `${when} 時` : `${when}時`) : '';
}
