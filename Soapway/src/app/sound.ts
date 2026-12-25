// All sounds are made here with oscillators and filtered noise; nothing is loaded.

export type SoundName =
  | 'tap' | 'grab' | 'join' | 'swap' | 'pop' | 'thorn' | 'zip' | 'flip' | 'ready' | 'set' | 'star' | 'pearl' | 'drain'
  | 'fill' | 'refuse' | 'door' | 'charm' | 'buy' | 'win' | 'lose' | 'perfect';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;
const last = new Map<SoundName, number>();

export function setSound(on: boolean): void {
  enabled = on;
  if (ctx && out) out.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.02);
}

/** Browsers let a page make sound only after a touch or a key; call this from both. */
export function unlock(): void {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    out = ctx.createGain();
    out.gain.value = enabled ? 0.5 : 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.ratio.value = 6;
    out.connect(limit).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
}

interface Tone {
  f: number;
  to?: number;
  at?: number;
  len: number;
  vol: number;
  type?: OscillatorType;
}

function tone({ f, to, at = 0, len, vol, type = 'sine' }: Tone): void {
  if (!ctx || !out) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + len);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + Math.min(0.012, len / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + len);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + len + 0.02);
}

function hiss(f: number, len: number, vol: number, at = 0, q = 1.2): void {
  if (!ctx || !out || !noise) return;
  const start = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = noise;
  band.type = 'bandpass';
  band.frequency.value = f;
  band.Q.value = q;
  gain.gain.setValueAtTime(vol, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + len);
  src.connect(band).connect(gain).connect(out);
  src.start(start, Math.random() * 0.5, len + 0.02);
}

const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
const note = (i: number): number => SCALE[Math.max(0, Math.min(SCALE.length - 1, i))]!;

/** `step` raises the pitch: which star, which pearl, how many films there are */
export function play(name: SoundName, step = 0): void {
  if (!enabled || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (now - (last.get(name) ?? -1) < 0.045) return;
  last.set(name, now);
  switch (name) {
    case 'tap':
      return tone({ f: 420, to: 620, len: 0.07, vol: 0.22, type: 'triangle' });
    case 'grab':
      return tone({ f: 260, to: 390, len: 0.1, vol: 0.2 });
    case 'join':
      tone({ f: note(step) / 2, to: note(step), len: 0.16, vol: 0.32 });
      return tone({ f: note(step) * 1.5, at: 0.07, len: 0.22, vol: 0.1 });
    case 'swap':
      tone({ f: 392, to: 784, len: 0.16, vol: 0.26, type: 'triangle' });
      return tone({ f: 587, at: 0.09, len: 0.2, vol: 0.18 });
    case 'pop':
      hiss(2600, 0.07, 0.7);
      return tone({ f: 900, to: 180, len: 0.11, vol: 0.4 });
    case 'thorn':
      hiss(4200, 0.12, 0.6, 0, 3);
      return tone({ f: 700, to: 110, len: 0.18, vol: 0.32, type: 'triangle' });
    case 'zip':
      return tone({ f: 620, to: 1240, len: 0.08, vol: 0.1 });
    case 'flip':
      return tone({ f: 1100, to: 760, len: 0.09, vol: 0.12 });
    case 'ready':
      tone({ f: 659, len: 0.16, vol: 0.14 });
      return tone({ f: 988, at: 0.08, len: 0.24, vol: 0.14 });
    case 'set':
      tone({ f: 196, to: 392, len: 0.22, vol: 0.34, type: 'triangle' });
      return tone({ f: 523, at: 0.12, len: 0.4, vol: 0.18 });
    case 'star':
      tone({ f: note(2 + step * 2), len: 0.3, vol: 0.3, type: 'triangle' });
      return tone({ f: note(2 + step * 2) * 2, len: 0.2, vol: 0.1 });
    case 'pearl':
      tone({ f: 1318 + step * 110, len: 0.07, vol: 0.18 });
      return tone({ f: 1976 + step * 110, at: 0.05, len: 0.2, vol: 0.16 });
    case 'drain':
      for (let i = 0; i < 4; i++) tone({ f: 300 - i * 34, to: 150 - i * 14, at: i * 0.11, len: 0.12, vol: 0.28 });
      return;
    case 'fill':
      for (let i = 0; i < 5; i++) tone({ f: 200 + i * 60, to: 330 + i * 80, at: i * 0.09, len: 0.12, vol: 0.24 });
      return;
    case 'refuse':
      tone({ f: 196, to: 165, len: 0.12, vol: 0.3, type: 'triangle' });
      return tone({ f: 165, to: 131, at: 0.12, len: 0.18, vol: 0.3, type: 'triangle' });
    case 'door':
      hiss(700, 0.3, 0.25, 0, 0.8);
      return tone({ f: 330, to: 660, len: 0.24, vol: 0.22 });
    case 'charm':
      for (let i = 0; i < 4; i++) tone({ f: note([0, 2, 3, 5][i]!), at: i * 0.07, len: 0.3, vol: 0.18, type: 'triangle' });
      return;
    case 'buy':
      tone({ f: 988, len: 0.08, vol: 0.2, type: 'triangle' });
      return tone({ f: 1319, at: 0.07, len: 0.28, vol: 0.2, type: 'triangle' });
    case 'perfect':
      for (let i = 0; i < 5; i++) tone({ f: note([0, 2, 3, 5, 7][i]!), at: i * 0.06, len: 0.5, vol: 0.14 });
      return;
    case 'win':
      [0, 2, 3, 5, 3, 5, 7].forEach((n, i) => tone({ f: note(n), at: i * 0.12, len: i === 6 ? 0.9 : 0.24, vol: 0.24, type: 'triangle' }));
      return;
    case 'lose':
      [392, 349, 311, 262].forEach((f, i) => tone({ f, to: f * 0.94, at: i * 0.18, len: 0.34, vol: 0.24, type: 'triangle' }));
      return;
  }
}
