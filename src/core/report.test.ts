import { describe, expect, it } from 'vitest';
import { enPages } from '../i18n/en-pages';
import { zhTW } from '../i18n/zh-TW';
import { browserName, buildReport, ISSUES_URL, MAX_REPORT_MESSAGE, MAX_REPORT_URL, reportUrl, type ReportInput } from './report';

const input: ReportInput = {
  message: ' The x key & more? ',
  level: { id: 'delete-x', version: 2, title: 'Delete a letter' },
  keys: ['x', '<Esc>', '`', '<Space>'],
  shown: null,
  browser: 'Firefox 153, Windows',
  lang: 'en',
};

describe('problem report', () => {
  it('holds the message, level, browser and keys, and the address gives back the same text', () => {
    const r = buildReport(input, enPages.report.issue);
    expect(r.title).toContain('Delete a letter');
    expect(r.body.startsWith('The x key & more?\n')).toBe(true);
    for (const part of ['delete-x, v2', 'Firefox 153, Windows', '```text\nx <Esc> ` <Space>\n```']) expect(r.body).toContain(part);
    const url = new URL(reportUrl(r));
    expect(url.origin + url.pathname).toBe(ISSUES_URL);
    expect([...url.searchParams.keys()]).toEqual(['title', 'body']);
    expect(url.searchParams.get('title')).toBe(r.title);
    expect(url.searchParams.get('body')).toBe(r.body);
  });

  it('leaves the keys out when asked, or when there are none', () => {
    expect(buildReport({ ...input, keys: null }, enPages.report.issue).body).not.toContain('```');
    expect(buildReport({ ...input, keys: [] }, enPages.report.issue).body).not.toContain('```');
  });

  it('stays short enough for GitHub: the oldest keys go first, and the text says so', () => {
    const keys = [...Array(2000).fill('<Space>'), 'Z'];
    for (const labels of [enPages.report.issue, zhTW.report.issue]) {
      const r = buildReport({ ...input, message: '字'.repeat(MAX_REPORT_MESSAGE), shown: '字'.repeat(100), keys }, labels);
      expect(reportUrl(r).length).toBeLessThanOrEqual(MAX_REPORT_URL);
      const kept = /```text\n(.*)\n```/.exec(r.body)![1]!.split(' ');
      expect(kept.at(-1)).toBe('Z');
      expect(r.body).toContain(String(keys.length - kept.length));
    }
  });
});

describe('browser name', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0', 'Edge 148, Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15', 'Safari 26, macOS'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0', 'Firefox 153, Linux'],
    ['something else', '?'],
  ])('%s', (agent, name) => expect(browserName(agent)).toBe(name));
});
