import { describe, expect, it } from 'vitest';
import { decodeAddress, decodeCuts, encodeAddress, encodeCuts } from '../../../src/app/address';
import { SOLID_IDS } from '../../../src/contracts';
import { classicCuts, getSolid, randomCuts, seededRng } from '../../../src/core';

describe('the address', () => {
  it('round-trips the closed solid and nets of every solid', () => {
    const rng = seededRng(11);
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      for (const cuts of [new Set<number>(), classicCuts(solid), randomCuts(solid, rng)]) {
        const back = decodeAddress(encodeAddress(id, cuts));
        expect(back?.solidId).toBe(id);
        expect([...back!.cuts].sort((a, b) => a - b)).toEqual([...cuts].sort((a, b) => a - b));
      }
    }
  });

  it('round-trips a partial set of cuts', () => {
    const back = decodeAddress(encodeAddress('cube', new Set([0, 5])));
    expect([...back!.cuts].sort((a, b) => a - b)).toEqual([0, 5]);
  });

  it('keeps the highest edge of the largest solid', () => {
    expect([...decodeCuts(encodeCuts(new Set([0, 89])))!].sort((a, b) => a - b)).toEqual([0, 89]);
  });

  it('names no solid for an empty or unknown address', () => {
    expect(decodeAddress('')).toBeNull();
    expect(decodeAddress('#')).toBeNull();
    expect(decodeAddress('#s=teapot')).toBeNull();
    expect(decodeAddress('#c=1')).toBeNull();
  });

  it('drops cuts that are not a number, not edges of the solid, or leave it in pieces', () => {
    expect(decodeAddress('#s=cube&c=!!')?.cuts.size).toBe(0);
    expect(decodeAddress('#s=cube&c=')?.cuts.size).toBe(0);
    // edge 20 of a solid with 12 edges
    expect(decodeAddress(`#s=cube&c=${encodeCuts(new Set([20]))}`)?.cuts.size).toBe(0);
    // every edge cut: the faces fall apart
    const all = new Set(getSolid('cube').edges.map((e) => e.id));
    expect(decodeAddress(`#s=cube&c=${encodeCuts(all)}`)?.cuts.size).toBe(0);
    // a very long number
    expect(decodeAddress(`#s=cube&c=${'z'.repeat(200)}`)?.cuts.size).toBe(0);
  });
});
