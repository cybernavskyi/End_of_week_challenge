// The parts of the gallery that need no page: the picture of a net, the seed and the wording.
import { describe, expect, it } from 'vitest';
import { SOLID_IDS, type FlatNet } from '../../../src/contracts';
import { buildTree, classicCuts, flattenNet, getSolid, randomCuts, seededRng } from '../../../src/core';
import { allNets } from '../../../src/core/shapes';
import { DEAL, captionFor, labelFor, seedFor, thumbnail } from '../../../src/app/gallery';

const flat = (id: (typeof SOLID_IDS)[number], cuts: ReadonlySet<number>): FlatNet => {
  const solid = getSolid(id);
  return flattenNet(solid, buildTree(solid, cuts)!);
};

/** Every point of a path made of M, L and Z only. */
const pointsOf = (d: string): [number, number][] => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe('thumbnail', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: every face drawn once, inside the box, the longer side level`, () => {
      const solid = getSolid(id);
      const rng = seededRng(3);
      for (const cuts of [classicCuts(solid), randomCuts(solid, rng), randomCuts(solid, rng)]) {
        const net = flat(id, cuts);
        const t = thumbnail(net);
        expect(t.d).toMatch(/^[MLZ\d. -]+$/);
        expect(t.d.match(/M/g)!.length).toBe(solid.faces.length);
        expect(t.d.match(/Z/g)!.length).toBe(solid.faces.length);
        const corners = solid.faces.reduce((sum, face) => sum + face.length, 0);
        const points = pointsOf(t.d);
        expect(points.length).toBe(corners);
        expect(t.width).toBeGreaterThanOrEqual(t.height - 1e-6);
        const [x, y, w, h] = t.viewBox.split(' ').map(Number) as [number, number, number, number];
        expect(w).toBeGreaterThan(t.width);
        expect(h).toBeGreaterThan(t.height);
        for (const [px, py] of points) {
          expect(px).toBeGreaterThan(x);
          expect(px).toBeLessThan(x + w);
          expect(py).toBeGreaterThan(y);
          expect(py).toBeLessThan(y + h);
        }
        // the picture keeps every side one edge long: it is the net turned, not stretched
        let at = 0;
        for (const face of solid.faces) {
          for (let i = 0; i < face.length; i++) {
            const a = points[at + i]!;
            const b = points[at + ((i + 1) % face.length)]!;
            expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(1, 2);
          }
          at += face.length;
        }
      }
    });
  }

  it('draws the cube nets square to the page: 4 by 3 or 5 by 2', () => {
    const sizes = new Set<string>();
    for (const item of allNets(getSolid('cube'))!) {
      const t = thumbnail(item.net);
      sizes.add(`${Math.round(t.width)}x${Math.round(t.height)}`);
      expect(t.width).toBeCloseTo(Math.round(t.width), 6);
      expect(t.height).toBeCloseTo(Math.round(t.height), 6);
    }
    expect([...sizes].sort()).toEqual(['4x3', '5x2']);
  });

  it('finds a box no larger than the net as it was laid out', () => {
    for (const id of SOLID_IDS) {
      const net = flat(id, classicCuts(getSolid(id)));
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const poly of net.polygons) {
        for (const p of poly) {
          minX = Math.min(minX, p[0]);
          maxX = Math.max(maxX, p[0]);
          minY = Math.min(minY, p[1]);
          maxY = Math.max(maxY, p[1]);
        }
      }
      const t = thumbnail(net);
      // the layout's own frame has a side of the root face level, so it is one of the angles tried
      expect(t.width * t.height).toBeLessThanOrEqual((maxX - minX) * (maxY - minY) + 1e-6);
    }
  });

  it('is the same picture on every call', () => {
    const net = flat('icosahedron', classicCuts(getSolid('icosahedron')));
    expect(thumbnail(net)).toEqual(thumbnail(net));
  });
});

describe('the wording', () => {
  it('says how many nets there are when the row has them all', () => {
    expect(captionFor(getSolid('cube'), true, 11)).toBe('All 11 nets of the cube');
    expect(captionFor(getSolid('octahedron'), true, 11)).toBe('All 11 nets of the octahedron');
    expect(captionFor(getSolid('tetrahedron'), true, 2)).toBe('Both nets of the tetrahedron');
    expect(captionFor(getSolid('truncated-icosahedron'), false, DEAL)).toBe('A few nets');
  });

  it('numbers the pictures from 1', () => {
    expect(labelFor(0, 11)).toBe('Net 1 of 11');
    expect(labelFor(2, 11)).toBe('Net 3 of 11');
  });
});

describe('seedFor', () => {
  it('is a different whole number for each solid, the same on every call', () => {
    const seeds = SOLID_IDS.map(seedFor);
    expect(new Set(seeds).size).toBe(SOLID_IDS.length);
    for (const seed of seeds) {
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThanOrEqual(0xffffffff);
    }
    expect(SOLID_IDS.map(seedFor)).toEqual(seeds);
  });
});
