import { describe, expect, it } from 'vitest';
import { cutPitch, note } from '../../../src/app/sound';

describe('sound pitches', () => {
  it('a note twelve semitones up is an octave', () => {
    expect(note(220, 12)).toBeCloseTo(440, 9);
    expect(note(220, 0)).toBe(220);
    expect(note(220, 7)).toBeCloseTo(329.63, 1);
  });

  it('the snip rises one octave over the cutting and stays in range', () => {
    expect(cutPitch(0)).toBeCloseTo(660, 9);
    expect(cutPitch(1)).toBeCloseTo(1320, 9);
    expect(cutPitch(0.5)).toBeGreaterThan(cutPitch(0.25));
    expect(cutPitch(-3)).toBeCloseTo(660, 9);
    expect(cutPitch(9)).toBeCloseTo(1320, 9);
  });
});
