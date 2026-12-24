import { useSyncExternalStore } from 'react';
import { streakNote } from '../core/note';
import type { SoundPref } from '../core/settings';

/**
 * Sound effects, made with Web Audio when they play: no audio files. Every
 * failure is silent, because the game must play the same without sound.
 *
 *   sfx.key()      a counted key (the editor plays this itself)
 *   sfx.blocked()  a key that does nothing here
 *   sfx.hit(n)     a target reached or a line fixed; the note rises with n, the streak
 *   sfx.reached()  a target reached with keys to spare: softer than any hit
 *   sfx.gotIt()    right this time, after going wrong just before: a step up into the note
 *   sfx.clear(s)   a level finished with s stars, at the pace it was played (stage 107)
 *   sfx.shorter()  fewer keys than ever before here: down, like the bar, then up
 *   sfx.star(i)    the ith star (0-2) lands on the result screen
 *   sfx.fanfare()  something rare: a new rank, a new best set
 */

let pref: SoundPref = 'off';
let lastOn: SoundPref = 'effects';
let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let noise: AudioBuffer | null = null;
const listeners = new Set<() => void>();
let onChange: (p: SoundPref) => void = () => {};

/** The app sets the stored choice here, and is told when a button changes it. */
export function initSound(p: SoundPref, changed: (p: SoundPref) => void): void {
  onChange = changed;
  if (p !== 'off') lastOn = p;
  if (p === pref) return;
  pref = p;
  listeners.forEach((l) => l());
}

export function useSoundPref(): [SoundPref, (p: SoundPref) => void] {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pref,
  );
  return [value, (p) => onChange(p)];
}

/** What the on/off button switches to. */
export const toggledSound = (p: SoundPref): SoundPref => (p === 'off' ? lastOn : 'off');

function audio(): AudioContext | null {
  if (pref === 'off' || typeof AudioContext === 'undefined') return null;
  // Browsers block sound until the player presses something (a reloaded result page has not seen a key yet).
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  try {
    if (!ctx) {
      // 'interactive' asks for the lowest delay between a key and its sound.
      ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      const master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(limiter).connect(ctx.destination);
      out = master;
      noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.05), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    // Safari has a state of its own ('interrupted') after a call or a locked screen.
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

interface Tone {
  hz: number;
  /** Seconds from now. */
  at?: number;
  /** Seconds until silent. */
  length: number;
  gain: number;
  type?: OscillatorType;
  /** Slide to this pitch. */
  to?: number;
}

function tone(ac: AudioContext, { hz, at = 0, length, gain, type = 'triangle', to }: Tone): void {
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  // A 3 ms rise: a sudden start would click.
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(g).connect(out!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function click(ac: AudioContext, hz: number, length: number, gain: number): void {
  const src = ac.createBufferSource();
  const band = ac.createBiquadFilter();
  const g = ac.createGain();
  src.buffer = noise;
  band.type = 'bandpass';
  band.frequency.value = hz;
  band.Q.value = 1.2;
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + length);
  src.connect(band).connect(g).connect(out!);
  src.start();
  src.stop(ac.currentTime + length);
}

function play(make: (ac: AudioContext) => void): void {
  const ac = audio();
  if (!ac) return;
  try {
    make(ac);
  } catch {
    // No sound is fine.
  }
}

export interface ClearOptions {
  /** The time between two keys, in ms. */
  pace?: number;
  /** It worked after several tries. */
  atLast?: boolean;
  /** Nothing new: done before, as well. */
  again?: boolean;
}

export const sfx = {
  key(): void {
    if (pref !== 'all') return;
    play((ac) => {
      // Slightly different each time, like real switches.
      const v = 0.9 + Math.random() * 0.2;
      click(ac, 2400 * v, 0.025, 0.22);
      tone(ac, { hz: 210 * v, to: 120, length: 0.035, gain: 0.07, type: 'sine' });
    });
  },
  blocked(): void {
    play((ac) => tone(ac, { hz: 150, to: 90, length: 0.09, gain: 0.16 }));
  },
  hit(streak = 0): void {
    play((ac) => {
      const hz = streakNote(streak);
      tone(ac, { hz, length: 0.16, gain: 0.2 });
      tone(ac, { hz: hz * 2, at: 0.03, length: 0.14, gain: 0.07, type: 'square' });
    });
  },
  reached(): void {
    play((ac) => tone(ac, { hz: streakNote(0) / 2, length: 0.1, gain: 0.14 }));
  },
  gotIt(): void {
    play((ac) => {
      tone(ac, { hz: streakNote(0) / 2, length: 0.09, gain: 0.16 });
      tone(ac, { hz: streakNote(3), at: 0.07, length: 0.22, gain: 0.2 });
    });
  },
  clear(stars: number, { pace = 300, atLast = false, again = false }: ClearOptions = {}): void {
    play((ac) => {
      const all = [0, 2, 3, 5].slice(0, 1 + Math.max(1, Math.min(3, stars)));
      const notes = again ? all.slice(-2) : all;
      // Fast hands hear a fast run. Never so slow that it holds up the result, never so fast that it blurs.
      const gap = Math.min(0.09, Math.max(0.045, pace / 4000));
      notes.forEach((n, i) => {
        const last = i === notes.length - 1;
        tone(ac, { hz: streakNote(n), at: i * gap, length: !last ? 0.14 : atLast ? 0.7 : again ? 0.25 : 0.4, gain: 0.2 });
        tone(ac, { hz: streakNote(n) / 2, at: i * gap, length: 0.16, gain: 0.08, type: 'square' });
      });
      // Ground under the run: this one was earned.
      if (atLast) for (const n of [0, 3]) tone(ac, { hz: streakNote(n) / 4, length: 0.9, gain: 0.16 });
    });
  },
  shorter(): void {
    play((ac) => {
      tone(ac, { hz: streakNote(5), to: streakNote(0), length: 0.26, gain: 0.12, type: 'sine' });
      tone(ac, { hz: streakNote(9), at: 0.26, length: 0.35, gain: 0.18 });
    });
  },
  star(i: number): void {
    play((ac) => {
      const hz = streakNote([5, 7, 8][i] ?? 8);
      click(ac, 900, 0.03, 0.3);
      tone(ac, { hz, length: 0.3, gain: 0.16 });
    });
  },
  fanfare(): void {
    play((ac) => {
      [5, 5, 7, 8, 10].forEach((n, i) => tone(ac, { hz: streakNote(n), at: [0, 0.1, 0.2, 0.3, 0.42][i]!, length: i === 4 ? 0.5 : 0.12, gain: 0.15 }));
    });
  },
};
