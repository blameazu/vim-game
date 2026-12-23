import { chinese } from './index';
import { enPages, type PageStrings } from './en-pages';

/** Text of the pages beside home, in the current locale. Import it only from screens that load on their own. */
export const pageStrings: PageStrings = chinese ?? enPages;
