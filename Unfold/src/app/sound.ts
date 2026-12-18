// Small synthesized feedback sounds (plans/T08-sound.md): a snip for a cut, a click for a rejoin,
// a thud for a refused cut, a rising chord when the solid opens and a falling one when it closes.
// Web Audio only, no files. The context is made at the first sound, which always follows a tap
// or a key press; without one the browser keeps it suspended and nothing is heard.

export interface Sound {
  /** `progress` is the share of the needed cuts made so far, 0 to 1: the snip rises with it. */
  cut(progress: number): void;
  rejoin(): void;
  refused(): void;
  opened(): void;
  closed(): void;
  muted(): boolean;
  setMuted(muted: boolean): void;
}

const KEY = 'unfold.muted';

/** Frequency of the note `semitones` above `base`. */
export function note(base: number, semitones: number): number {
  return base * 2 ** (semitones / 12);
}

/** The snip's pitch for a share of the cuts made: one octave over the whole cutting. */
export function cutPitch(progress: number): number {
  return note(660, 12 * Math.max(0, Math.min(1, progress)));
}

export function createSound(): Sound {
  let muted = false;
  try {
    muted = localStorage.getItem(KEY) === '1';
  } catch {
    // no storage: the choice lasts for this visit
  }
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  /** When the last snip was played, in the context's seconds: a run of cuts must not pile up. */
  let lastSnip = -1;
  /** When the context was made, by the page's clock: it needs a moment to start running. */
  let madeAt = 0;
  const LEVEL = 0.8;

  /** The context, running, or null when muted or not available. */
  const audio = (): { ctx: AudioContext; master: GainNode } | null => {
    if (muted) return null;
    if (!ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
      master = ctx.createGain();
      master.gain.value = LEVEL;
      master.connect(ctx.destination);
      madeAt = performance.now();
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    // A sound scheduled on a context that is not running would wait and play later, out of
    // place. A context just made is given half a second to start.
    if (ctx.state !== 'running' && performance.now() - madeAt > 500) return null;
    return master ? { ctx, master } : null;
  };

  const tone = (freq: number, at: number, length: number, level: number, type: OscillatorType, slideTo?: number): void => {
    const a = audio();
    if (!a) return;
    const t = a.ctx.currentTime + at;
    const osc = a.ctx.createOscillator();
    const gain = a.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(a.master);
    osc.start(t);
    osc.stop(t + length + 0.03);
  };

  const hiss = (length: number, level: number, cutoff: number): void => {
    const a = audio();
    if (!a) return;
    if (!noise) {
      noise = a.ctx.createBuffer(1, Math.floor(a.ctx.sampleRate * 0.2), a.ctx.sampleRate);
      const data = noise.getChannelData(0);
      // a fixed sequence: the same snip every time
      let seed = 12345;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = seed / 2147483648 - 1;
      }
    }
    const t = a.ctx.currentTime;
    const source = a.ctx.createBufferSource();
    source.buffer = noise;
    const filter = a.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = cutoff;
    const gain = a.ctx.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(filter).connect(gain).connect(a.master);
    source.start(t);
    source.stop(t + length + 0.02);
  };

  // The context is made or woken at a gesture, so that a sound scheduled a moment later from a
  // timer (a net being cut edge by edge) finds it running. Safari starts audio only from one.
  const wake = (): void => {
    audio();
  };
  for (const type of ['pointerup', 'click', 'keydown'] as const) window.addEventListener(type, wake, { capture: true, passive: true });

  const chord = (steps: readonly number[], gap: number): void => {
    steps.forEach((s, i) => {
      tone(note(220, s), i * gap, 0.5, 0.09, 'triangle');
      tone(note(220, s) * 1.005, i * gap, 0.5, 0.05, 'sine');
    });
  };

  return {
    cut(progress) {
      const a = audio();
      if (!a || a.ctx.currentTime - lastSnip < 0.03) return;
      lastSnip = a.ctx.currentTime;
      hiss(0.06, 0.16, 3200);
      tone(cutPitch(progress), 0, 0.09, 0.08, 'triangle', cutPitch(progress) * 0.8);
    },
    rejoin() {
      tone(330, 0, 0.1, 0.09, 'sine', 440);
    },
    refused() {
      tone(196, 0, 0.18, 0.12, 'triangle', 123);
    },
    opened() {
      chord([0, 7, 12, 16, 19], 0.07);
    },
    closed() {
      chord([12, 7, 0], 0.06);
    },
    muted: () => muted,
    setMuted(next) {
      muted = next;
      try {
        localStorage.setItem(KEY, next ? '1' : '0');
      } catch {
        // no storage
      }
      // by level, not by suspending: what is already scheduled must not wait and play later
      if (ctx && master) master.gain.setValueAtTime(next ? 0 : LEVEL, ctx.currentTime);
    },
  };
}
