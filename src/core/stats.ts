import type { LevelInfo } from './types';
import type { SaveData } from './storage';
import { splitCommands } from './commands';
import { addDays } from './daily';
import { parOf } from './scoring';

export interface CommandCount {
  command: string;
  uses: number;
}

/** Commands used most in finished plays. */
export function topCommands(save: SaveData, max = 5): CommandCount[] {
  const counts = new Map<string, number>();
  for (const r of save.records) {
    if (!r.completed) continue;
    for (const c of splitCommands(r.keys.map((k) => k.key))) {
      for (const p of c.parts) counts.set(p, (counts.get(p) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([command, uses]) => ({ command, uses }))
    .sort((a, b) => b.uses - a.uses || a.command.localeCompare(b.command))
    .slice(0, max);
}

export interface DayStats {
  date: string;
  plays: number;
  /** Average of keys for 3 stars / your keys (100 = as short as that). null if no plays. */
  efficiency: number | null;
}

/** Finished plays and key efficiency per UTC day, oldest first, ending today. */
export function trend(save: SaveData, levelById: (id: string) => LevelInfo | undefined, today: string, days = 7): DayStats[] {
  const out: DayStats[] = [];
  for (let i = days - 1; i >= 0; i--) out.push({ date: addDays(today, -i), plays: 0, efficiency: null });
  const sums = new Map<string, number>();
  for (const r of save.records) {
    const day = out.find((d) => d.date === r.startedAt.slice(0, 10));
    const level = levelById(r.levelId);
    if (!day || !r.completed || !level || r.totalKeys === 0) continue;
    day.plays++;
    sums.set(day.date, (sums.get(day.date) ?? 0) + Math.min(1, parOf(level) / r.totalKeys));
  }
  for (const d of out) if (d.plays > 0) d.efficiency = Math.round((sums.get(d.date)! / d.plays) * 100);
  return out;
}

/** Daily puzzles finished at least once (each date and tier counts once). */
export function solvedDailies(save: SaveData): number {
  const seen = new Set<string>();
  for (const r of save.records) if (r.completed && r.mode?.kind === 'daily') seen.add(`${r.mode.date}/${r.mode.tier}`);
  return seen.size;
}
