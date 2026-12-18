// Ready-made nets (classic and random), and the classic results: 11 nets of the cube, 11 of the
// octahedron, 2 of the tetrahedron, counted up to turning and mirroring.
import { describe, expect, it } from 'vitest';
import { SOLID_IDS, type Solid } from '../../../src/contracts';
import { buildTree, classicCuts, countCuttings, cutsNeeded, findOverlaps, flattenNet, getSolid, isNet, overlapCount, randomCuts, seededRng } from '../../../src/core';
import { canonicalShape, cell, combinations, isSpanningTree, latticeFaces, type Lattice } from './helpers';

const key = (cuts: ReadonlySet<number>): string => [...cuts].sort((a, b) => a - b).join(',');

describe('seededRng', () => {
  it('gives the same numbers for the same seed, in [0, 1), and others for another seed', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const c = seededRng(43);
    let same = 0;
    let sum = 0;
    for (let i = 0; i < 2000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      if (x === c()) same++;
      sum += x;
    }
    expect(same).toBeLessThan(5);
    expect(Math.abs(sum / 2000 - 0.5)).toBeLessThan(0.03);
  });
});

describe('overlapCount', () => {
  it('is Infinity when the cuts make no net and 0 for the classic net', () => {
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      expect(overlapCount(solid, new Set())).toBe(Infinity);
      expect(overlapCount(solid, classicCuts(solid))).toBe(0);
    }
  });
});

describe('classicCuts', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: a net with no overlap, the same on every call`, () => {
      const solid = getSolid(id);
      const first = classicCuts(solid);
      expect(first.size).toBe(cutsNeeded(solid));
      expect(isNet(solid, first)).toBe(true);
      expect(isSpanningTree(solid, first)).toBe(true);
      const tree = buildTree(solid, first);
      expect(tree).not.toBeNull();
      expect(findOverlaps(flattenNet(solid, tree!))).toEqual([]);
      expect(overlapCount(solid, first)).toBe(0);
      const second = classicCuts(solid);
      expect(second).toEqual(first);
      expect(second).not.toBe(first);
      // a caller that changes its copy does not change the next one
      second.clear();
      first.add(-99);
      expect(key(classicCuts(solid))).toBe(key(new Set([...first].filter((e) => e !== -99))));
    });

    it(`${id}: the classic net is a flower, every face as near its first face as the solid allows`, () => {
      const solid = getSolid(id);
      const cuts = classicCuts(solid);
      // from some face, each face is as many hinges away in the net as it is faces away on the solid
      let flowerRoots = 0;
      for (let root = 0; root < solid.faces.length; root++) {
        const onSolid = new Array<number>(solid.faces.length).fill(-1);
        onSolid[root] = 0;
        const queue = [root];
        for (let head = 0; head < queue.length; head++) {
          const f = queue[head]!;
          for (const e of solid.faceEdges[f]!) {
            const edge = solid.edges[e]!;
            const g = edge.f0 === f ? edge.f1 : edge.f0;
            if (onSolid[g] === -1) {
              onSolid[g] = onSolid[f]! + 1;
              queue.push(g);
            }
          }
        }
        const inNet = buildTree(solid, cuts, root)!.depth;
        if (inNet.every((d, f) => d === onSolid[f])) flowerRoots++;
      }
      expect(flowerRoots).toBeGreaterThanOrEqual(1);
    });
  }

  it('cube: the Latin cross, a row of four squares with one square on each side of the same square', () => {
    const cube = getSolid('cube');
    const net = flattenNet(cube, buildTree(cube, classicCuts(cube))!);
    const { faces, error } = latticeFaces(net, 'square');
    expect(error).toBeLessThan(1e-9);
    const latinCross = [cell(1, 0), cell(1, 1), cell(1, 2), cell(1, 3), cell(0, 2), cell(2, 2)];
    expect(canonicalShape(faces, 'square')).toBe(canonicalShape(latinCross, 'square'));
    // and it is not mistaken for its neighbours among the eleven
    const tee = [cell(1, 0), cell(1, 1), cell(1, 2), cell(1, 3), cell(0, 3), cell(2, 3)];
    const straightL = [cell(1, 0), cell(1, 1), cell(1, 2), cell(1, 3), cell(0, 3), cell(2, 0)];
    expect(canonicalShape(faces, 'square')).not.toBe(canonicalShape(tee, 'square'));
    expect(canonicalShape(faces, 'square')).not.toBe(canonicalShape(straightL, 'square'));
    // a mirror image and a quarter turn are the same shape
    const turned = latinCross.map((face) => face.map((p) => [-p[1], p[0]] as const));
    const mirrored = latinCross.map((face) => face.map((p) => [-p[0], p[1]] as const));
    expect(canonicalShape(turned, 'square')).toBe(canonicalShape(latinCross, 'square'));
    expect(canonicalShape(mirrored, 'square')).toBe(canonicalShape(latinCross, 'square'));
  });
});

describe('randomCuts', () => {
  const SEEDS = 150;
  for (const id of SOLID_IDS) {
    it(`${id}: always a net, free of overlap, varied across seeds and repeatable (${SEEDS} seeds)`, () => {
      const solid = getSolid(id);
      const distinct = new Set<string>();
      let overlapping = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const cuts = randomCuts(solid, seededRng(seed));
        expect(cuts.size).toBe(cutsNeeded(solid));
        expect(isNet(solid, cuts)).toBe(true);
        expect(isSpanningTree(solid, cuts)).toBe(true);
        if (overlapCount(solid, cuts) !== 0) overlapping++;
        distinct.add(key(cuts));
        if (seed <= 5) expect(key(randomCuts(solid, seededRng(seed)))).toBe(key(cuts));
      }
      // the rate of overlapping nets, should it ever not be zero
      expect(overlapping, `${overlapping} of ${SEEDS} random nets overlap`).toBe(0);
      // the tetrahedron has only 16 ways to be cut; the others have hundreds or more
      const ways = Number(countCuttings(solid));
      expect(distinct.size).toBeGreaterThanOrEqual(Math.min(ways, SEEDS) * 0.6);
    });

    it(`${id}: one generator gives a run of different nets`, () => {
      const solid = getSolid(id);
      const rng = seededRng(99);
      const distinct = new Set<string>();
      for (let i = 0; i < 40; i++) {
        const cuts = randomCuts(solid, rng);
        expect(isNet(solid, cuts)).toBe(true);
        distinct.add(key(cuts));
      }
      expect(distinct.size).toBeGreaterThanOrEqual(id === 'tetrahedron' ? 8 : 25);
    });
  }

  it('still returns a net when it may try only once, or not at all', () => {
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      expect(isNet(solid, randomCuts(solid, seededRng(1), 1))).toBe(true);
      expect(isNet(solid, randomCuts(solid, seededRng(1), 0))).toBe(true);
    }
  });
});

/** Every net of a small solid, laid flat: how many, how many overlap, and the distinct shapes. */
function census(solid: Solid, lattice: Lattice): { nets: number; overlapping: number; shapes: Set<string>; error: number; stacked: number } {
  const shapes = new Set<string>();
  let nets = 0;
  let overlapping = 0;
  let error = 0;
  let stacked = 0;
  for (const pick of combinations(solid.edges.length, cutsNeeded(solid))) {
    const cuts = new Set(pick);
    if (!isNet(solid, cuts)) continue;
    nets++;
    const net = flattenNet(solid, buildTree(solid, cuts)!);
    if (findOverlaps(net).length > 0) overlapping++;
    const { faces, error: off } = latticeFaces(net, lattice);
    error = Math.max(error, off);
    // on a lattice, two faces overlap exactly when they are the same cell
    const cells = new Set(faces.map((face) => face.map((p) => `${p[0]},${p[1]}`).sort().join(' ')));
    if (cells.size !== faces.length) stacked++;
    shapes.add(canonicalShape(faces, lattice));
  }
  return { nets, overlapping, shapes, error, stacked };
}

describe('every net of the small solids', () => {
  it('cube: 384 ways to cut, 11 nets up to turning and mirroring, none overlapping', () => {
    const result = census(getSolid('cube'), 'square');
    expect(result.nets).toBe(384);
    expect(result.error).toBeLessThan(1e-9);
    expect(result.overlapping).toBe(0);
    expect(result.stacked).toBe(0);
    expect(result.shapes.size).toBe(11);
  });

  it('tetrahedron: 16 ways to cut, 2 nets, none overlapping', () => {
    const result = census(getSolid('tetrahedron'), 'triangular');
    expect(result.nets).toBe(16);
    expect(result.error).toBeLessThan(1e-9);
    expect(result.overlapping).toBe(0);
    expect(result.stacked).toBe(0);
    expect(result.shapes.size).toBe(2);
  });

  it('octahedron: 384 ways to cut, 11 nets, none overlapping', () => {
    const result = census(getSolid('octahedron'), 'triangular');
    expect(result.nets).toBe(384);
    expect(result.error).toBeLessThan(1e-9);
    expect(result.overlapping).toBe(0);
    expect(result.stacked).toBe(0);
    expect(result.shapes.size).toBe(11);
  });

  it('the cube nets do not depend on which face is the root', () => {
    const cube = getSolid('cube');
    const shapes = new Set<string>();
    let moved = 0;
    for (const pick of combinations(cube.edges.length, cutsNeeded(cube))) {
      const cuts = new Set(pick);
      if (!isNet(cube, cuts)) continue;
      const seen = new Set<string>();
      for (let root = 0; root < cube.faces.length; root++) {
        seen.add(canonicalShape(latticeFaces(flattenNet(cube, buildTree(cube, cuts, root)!), 'square').faces, 'square'));
      }
      if (seen.size !== 1) moved++;
      for (const s of seen) shapes.add(s);
    }
    expect(moved).toBe(0);
    expect(shapes.size).toBe(11);
  });
});
