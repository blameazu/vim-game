import { isNewer } from './isNewer';
import { starsFor } from './scoring';

/** Best results of the split window levels. Apart from the main save: optional, and only on this device. */
export const WINDOWS_KEY = 'vim-path-coach/windows';

export interface WindowBest {
  version: number;
  keys: number;
  stars: number;
}
export interface WindowSave {
  v: 1;
  best: Record<string, WindowBest>;
}

export const emptyWindows = (): WindowSave => ({ v: 1, best: {} });

/** Read stored results; anything unreadable starts fresh. */
export function parseWindows(text: string | null): WindowSave {
  try {
    const raw = JSON.parse(text ?? 'null') as Partial<WindowSave> | null;
    if (!raw || (raw.v !== 1 && !isNewer(raw.v, 1)) || !raw.best || typeof raw.best !== 'object') return emptyWindows();
    const best: WindowSave['best'] = {};
    for (const [id, b] of Object.entries(raw.best))
      if (b && [b.version, b.keys, b.stars].every((n) => typeof n === 'number' && Number.isFinite(n))) best[id] = { version: b.version, keys: b.keys, stars: Math.min(3, Math.max(1, Math.round(b.stars))) };
    return { v: 1, best };
  } catch {
    return emptyWindows();
  }
}

/** Add a finished play: the most stars and the fewest keys of this version are kept. */
export function addWindowPlay(s: WindowSave, level: { id: string; version: number }, keys: number, recommended: number, hints: number): WindowSave {
  const stars = starsFor(true, keys, recommended, hints);
  const old = s.best[level.id];
  const same = old && old.version === level.version ? old : undefined;
  return { v: 1, best: { ...s.best, [level.id]: { version: level.version, keys: Math.min(keys, same?.keys ?? keys), stars: Math.max(stars, same?.stars ?? 0) } } };
}
