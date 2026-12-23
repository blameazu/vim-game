import type { Key } from './types';

/**
 * A problem report as a prefilled GitHub issue. Nothing is sent from here: the player reads the
 * whole text first, and GitHub asks once more before it is published.
 */

export const ISSUES_URL = 'https://github.com/blameazu/vim-game/issues/new';

export const MAX_REPORT_MESSAGE = 500;
/** GitHub refuses addresses over about 8000 characters. */
export const MAX_REPORT_URL = 7500;

export interface ReportInput {
  message: string;
  level: { id: string; version: number; title: string };
  /** Null when the player leaves the keys out. */
  keys: readonly Key[] | null;
  /** The last message the game showed, if any. */
  shown?: string | null;
  /** From `browserName`. */
  browser: string;
  /** Interface language. */
  lang: string;
}

export interface ReportLabels {
  title(level: string): string;
  /** Between a label and its value. */
  colon: string;
  level: string;
  shown: string;
  browser: string;
  lang: string;
  keys(n: number): string;
  /** The oldest keys, left out to keep the address short enough. */
  keysCut(n: number): string;
}

export interface Report {
  title: string;
  body: string;
}

export const reportUrl = (r: Report) => `${ISSUES_URL}?title=${encodeURIComponent(r.title)}&body=${encodeURIComponent(r.body)}`;

/** The issue exactly as it will be filled in. A long key list loses its oldest keys. */
export function buildReport(input: ReportInput, labels: ReportLabels): Report {
  const { level, keys } = input;
  const make = (cut: number): Report => {
    const facts = [
      `- ${labels.level}${labels.colon}${level.title} (${level.id}, v${level.version})`,
      ...(input.shown ? [`- ${labels.shown}${labels.colon}${input.shown}`] : []),
      `- ${labels.browser}${labels.colon}${input.browser}`,
      `- ${labels.lang}${labels.colon}${input.lang}`,
    ];
    const list = keys && keys.length > 0 ? [`${labels.keys(keys.length)}${cut ? ` ${labels.keysCut(cut)}` : ''}`, '', '```text', keys.slice(cut).join(' '), '```'] : [];
    return { title: labels.title(level.title), body: [input.message.trim(), '', ...facts, ...(list.length ? ['', ...list] : [])].join('\n').trimStart() };
  };
  const total = keys?.length ?? 0;
  let cut = 0;
  let report = make(cut);
  while (cut < total && reportUrl(report).length > MAX_REPORT_URL) {
    cut = Math.min(total, cut + 20);
    report = make(cut);
  }
  return report;
}

/** Browser and system in a few words ("Firefox 153, Windows"): enough to repeat a bug, and no more than that. */
export function browserName(agent: string): string {
  const browsers: [string, RegExp][] = [
    ['Edge', /Edg\/(\d+)/],
    ['Opera', /OPR\/(\d+)/],
    ['Firefox', /Firefox\/(\d+)/],
    ['Chrome', /Chrome\/(\d+)/],
    ['Safari', /Version\/(\d+)[\d.]* .*Safari/],
  ];
  const systems: [string, RegExp][] = [
    ['Windows', /Windows/],
    ['ChromeOS', /CrOS/],
    ['Android', /Android/],
    ['iOS', /iPhone|iPad/],
    ['macOS', /Mac OS X/],
    ['Linux', /Linux/],
  ];
  const b = browsers.flatMap(([name, re]) => {
    const m = re.exec(agent);
    return m ? [`${name} ${m[1]}`] : [];
  })[0];
  const s = systems.find(([, re]) => re.test(agent))?.[0];
  return [b, s].filter(Boolean).join(', ') || '?';
}
