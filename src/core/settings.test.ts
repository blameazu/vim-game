import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, saveSettings, SETTINGS_KEY } from './settings';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('settings', () => {
  it('round-trips and falls back to defaults on bad data or broken storage', () => {
    const s = mem();
    expect(loadSettings(s)).toEqual(defaultSettings());
    const mine = { version: 1 as const, textSize: 'l' as const, language: 'zh-TW' as const, terminal: true, look: { gi: 'crimson', dojo: 'dawn', cursor: 'jade' }, ghost: true, stats: true, sound: 'effects' as const };
    expect(saveSettings(s, mine)).toBe(true);
    expect(loadSettings(s)).toEqual(mine);
    s.setItem(SETTINGS_KEY, '{"version":1,"look":{"gi":"<script>","dojo":3}}');
    expect(loadSettings(s).look).toEqual(defaultSettings().look);
    // A file from before the language setting keeps its text size.
    s.setItem(SETTINGS_KEY, '{"version":1,"textSize":"s"}');
    expect(loadSettings(s)).toEqual({ ...defaultSettings(), textSize: 's' });
    s.setItem(SETTINGS_KEY, '{"version":1,"ghost":"yes"}');
    expect(loadSettings(s).ghost).toBe(false);
    s.setItem(SETTINGS_KEY, '{"version":1,"sound":"loud"}');
    expect(loadSettings(s).sound).toBe('all');
    s.setItem(SETTINGS_KEY, '{"version":1,"textSize":"huge"}');
    expect(loadSettings(s)).toEqual(defaultSettings());
    s.setItem(SETTINGS_KEY, 'nope');
    expect(loadSettings(s)).toEqual(defaultSettings());
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(loadSettings(broken)).toEqual(defaultSettings());
    expect(saveSettings(broken, defaultSettings())).toBe(false);
    expect(loadSettings(null)).toEqual(defaultSettings());
  });
});
