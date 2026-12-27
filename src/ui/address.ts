/** The game's address on the web, for links that leave a copy of the game which has none of its own. */
const HOME = 'https://blameazu.github.io/vim-game/';

/**
 * The copy for itch.io (stage 152, `npm run build:itch`) runs in a frame, from a folder without a server that sends
 * every page to the game. There the page is after a #: `index.html#/levels/move-w-b`.
 */
export const IN_FRAME = import.meta.env?.MODE === 'itch';

const BASE = import.meta.env?.BASE_URL ?? '/';

/** Where the browser is: the path of a screen with its `?`, as in `pathOf` (routes.ts). */
export function here(): { path: string; search: string } {
  if (IN_FRAME) {
    const [path = '', search = ''] = location.hash.replace(/^#?\/?/, '').split('?');
    return { path, search: search && `?${search}` };
  }
  return { path: location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '', search: location.search };
}

/** The link to the path of a screen. */
export const hrefOf = (path: string): string => (IN_FRAME ? `#/${path}` : BASE + path);

/** The site's own address (for share text): origin plus base, no page path. */
export const siteUrl = (): string => (IN_FRAME ? HOME : `${location.origin}${BASE}`);
