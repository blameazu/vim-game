import type { LevelInfo } from '../core/types';
import { loc, strings } from '../i18n';
import type { Screen } from './routes';

/** The browser tab's title: the page first, so several tabs and the history can be told apart. */
export function pageTitle(screen: Screen, level: LevelInfo | undefined): string {
  const page = (): string => {
    switch (screen.name) {
      case 'play':
      case 'result':
        return level ? loc(level.title) : '';
      case 'endless':
        return strings.endless.title;
      case 'windows':
        return strings.windows.title;
      case 'dusk':
        return strings.dusk.title;
      case 'realVim':
        return strings.realVim.link;
      case 'chapters':
        return strings.chaptersPage.link;
      case 'leaderboard':
        return strings.board.heading;
      case 'profile':
        return `${strings.profile.tabs[screen.tab]} · ${strings.pageTitles.profile}`;
      case 'select':
        return '';
    }
  };
  const name = page();
  return name ? `${name} · ${strings.appTitle}` : strings.pageTitles.home;
}
