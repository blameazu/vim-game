/**
 * Stored by a newer version of the game, which was taken back (docs/going-back.md). Such data is read as far as it
 * is understood: starting fresh would write over what the player has.
 */
export const isNewer = (version: unknown, mine: number): boolean => typeof version === 'number' && Number.isInteger(version) && version > mine;
