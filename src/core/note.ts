/** Major pentatonic: any two notes sound fine together, so fast play never clashes. */
const STEPS = [0, 2, 4, 7, 9];
const BASE_HZ = 523.25; // C5
const TOP = 14;

/** The note for the nth success in a row (0 = the first). It rises, then stays at the top. */
export function streakNote(n: number): number {
  const i = Math.min(Math.max(0, Math.floor(n)), TOP);
  const semitones = 12 * Math.floor(i / STEPS.length) + STEPS[i % STEPS.length]!;
  return BASE_HZ * 2 ** (semitones / 12);
}
