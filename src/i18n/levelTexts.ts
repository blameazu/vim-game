import type { Level } from '../core/types';

/** Every English text of a level that is shown to the player. */
export function levelTexts(level: Level): string[] {
  const out = [level.title.en, ...level.intro.map((t) => t.en), ...level.newCommands.map((c) => c.description.en)];
  out.push(level.recommended.reason.en);
  if (level.recommended.whyLonger) out.push(level.recommended.whyLonger.en);
  out.push(...level.hints.map((h) => h.en));
  return out;
}
