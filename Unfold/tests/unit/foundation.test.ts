// The foundation's own quick proof that the core stands up; T01 tests it in depth.
import { describe, expect, it } from 'vitest';
import { SOLID_IDS } from '../../src/contracts';
import { buildTree, classicCuts, countCuttings, cutsNeeded, flattenNet, getSolid, isNet, overlapCount, randomCuts, seededRng } from '../../src/core';

const COUNTS: Record<string, [number, number, number]> = {
  tetrahedron: [4, 6, 4],
  cube: [8, 12, 6],
  octahedron: [6, 12, 8],
  dodecahedron: [20, 30, 12],
  icosahedron: [12, 30, 20],
  cuboctahedron: [12, 24, 14],
  icosidodecahedron: [30, 60, 32],
  'truncated-icosahedron': [60, 90, 32],
  rhombicuboctahedron: [24, 48, 26],
};

describe('foundation', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: counts, classic net, random net`, () => {
      const solid = getSolid(id);
      expect([solid.vertices.length, solid.edges.length, solid.faces.length]).toEqual(COUNTS[id]);
      const classic = classicCuts(solid);
      expect(classic.size).toBe(cutsNeeded(solid));
      expect(isNet(solid, classic)).toBe(true);
      expect(overlapCount(solid, classic)).toBe(0);
      const tree = buildTree(solid, classic)!;
      const net = flattenNet(solid, tree);
      for (const poly of net.polygons) {
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i]!;
          const b = poly[(i + 1) % poly.length]!;
          expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(1, 9);
        }
      }
      const rng = seededRng(7);
      for (let i = 0; i < 5; i++) {
        const cuts = randomCuts(solid, rng);
        expect(isNet(solid, cuts)).toBe(true);
        expect(overlapCount(solid, cuts)).toBe(0);
      }
    });
  }

  it('counts the ways to cut', () => {
    expect(countCuttings(getSolid('tetrahedron'))).toBe(16n);
    expect(countCuttings(getSolid('cube'))).toBe(384n);
    expect(countCuttings(getSolid('octahedron'))).toBe(384n);
    expect(countCuttings(getSolid('dodecahedron'))).toBe(5184000n);
    expect(countCuttings(getSolid('icosahedron'))).toBe(5184000n);
  });
});
