// Cuts, allowed cuts, trees and the count of cuttings.
import { describe, expect, it } from 'vitest';
import { SOLID_IDS, type Solid } from '../../../src/contracts';
import { buildTree, canCut, classicCuts, countCuttings, cutsFromJoined, cutsNeeded, getSolid, isConnected, isNet, seededRng } from '../../../src/core';
import { combinations, cutUntilStuck, isSpanningTree } from './helpers';

const SEEDS = 40;

/** Depth of every face from `root` over the joined edges, by a walk of this file's own. -1 when not reached. */
function depthsFrom(solid: Solid, cuts: ReadonlySet<number>, root: number): number[] {
  const depth = new Array<number>(solid.faces.length).fill(-1);
  depth[root] = 0;
  const queue = [root];
  for (let head = 0; head < queue.length; head++) {
    const f = queue[head]!;
    for (const edge of solid.edges) {
      if (cuts.has(edge.id) || (edge.f0 !== f && edge.f1 !== f)) continue;
      const g = edge.f0 === f ? edge.f1 : edge.f0;
      if (depth[g] === -1) {
        depth[g] = depth[f]! + 1;
        queue.push(g);
      }
    }
  }
  return depth;
}

const PRIMES = [2305843009213693951n, 1000000007n, 998244353n] as const;

function powMod(base: bigint, exponent: bigint, p: bigint): bigint {
  let result = 1n;
  let b = ((base % p) + p) % p;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % p;
    b = (b * b) % p;
    e >>= 1n;
  }
  return result;
}

/**
 * The spanning trees of the corner graph modulo the prime `p`, by this file's own elimination in
 * modular arithmetic. A plane graph and its dual have the same number of spanning trees, so this
 * must agree with the count over the faces.
 */
function countCornerTreesMod(solid: Solid, p: bigint): bigint {
  const n = solid.vertices.length - 1;
  const m: bigint[][] = Array.from({ length: n }, () => new Array<bigint>(n).fill(0n));
  for (const e of solid.edges) {
    // corner 0 is the one left out
    const a = e.a - 1;
    const b = e.b - 1;
    if (a >= 0) m[a]![a] = m[a]![a]! + 1n;
    if (b >= 0) m[b]![b] = m[b]![b]! + 1n;
    if (a >= 0 && b >= 0) {
      m[a]![b] = m[a]![b]! - 1n;
      m[b]![a] = m[b]![a]! - 1n;
    }
  }
  for (const row of m) for (let j = 0; j < n; j++) row[j] = ((row[j]! % p) + p) % p;
  let det = 1n;
  for (let k = 0; k < n; k++) {
    let pivot = k;
    while (pivot < n && m[pivot]![k] === 0n) pivot++;
    if (pivot === n) return 0n;
    if (pivot !== k) {
      const row = m[k]!;
      m[k] = m[pivot]!;
      m[pivot] = row;
      det = (p - det) % p;
    }
    det = (det * m[k]![k]!) % p;
    const inverse = powMod(m[k]![k]!, p - 2n, p);
    for (let i = k + 1; i < n; i++) {
      const factor = (m[i]![k]! * inverse) % p;
      if (factor === 0n) continue;
      for (let j = k; j < n; j++) m[i]![j] = (((m[i]![j]! - factor * m[k]![j]!) % p) + p) % p;
    }
  }
  return det;
}

describe('cutsNeeded', () => {
  it('is one fewer than the corners', () => {
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      expect(cutsNeeded(solid)).toBe(solid.vertices.length - 1);
      expect(cutsNeeded(solid)).toBe(solid.edges.length - (solid.faces.length - 1));
    }
  });
});

describe('canCut', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: refuses a cut already made, an id out of range and a cut that frees a face`, () => {
      const solid = getSolid(id);
      const E = solid.edges.length;
      const cuts = new Set<number>();
      expect(canCut(solid, cuts, -1)).toBe(false);
      expect(canCut(solid, cuts, E)).toBe(false);
      expect(canCut(solid, cuts, E + 7)).toBe(false);
      for (let e = 0; e < E; e++) expect(canCut(solid, cuts, e)).toBe(true);
      // cut round face 0: every side but the last is allowed, the last would let the face fall off
      const sides = solid.faceEdges[0]!;
      for (let i = 0; i < sides.length - 1; i++) {
        expect(canCut(solid, cuts, sides[i]!)).toBe(true);
        cuts.add(sides[i]!);
        expect(canCut(solid, cuts, sides[i]!)).toBe(false);
        expect(isConnected(solid, cuts)).toBe(true);
      }
      const last = sides[sides.length - 1]!;
      expect(canCut(solid, cuts, last)).toBe(false);
      expect(cuts.size).toBe(sides.length - 1); // canCut changes nothing
      expect(isConnected(solid, new Set([...cuts, last]))).toBe(false);
      // the same for the last face, which is not the one the search starts from
      const far = solid.faces.length - 1;
      const farCuts = new Set(solid.faceEdges[far]!.slice(1));
      expect(isConnected(solid, farCuts)).toBe(true);
      expect(canCut(solid, farCuts, solid.faceEdges[far]![0]!)).toBe(false);
    });
  }

  // Was a doubt (fixed in T00, 2026-12-18): an id that is not a whole number passed the range check and was then compared
  // with whole edge ids, so nothing is cut but the answer is "allowed". The contract says edge
  // ids, so this matters only if a caller (the address codec) lets such a value through.
  it('refuses an id that is not a whole number', () => {
    const cube = getSolid('cube');
    expect(canCut(cube, new Set(), 0.5)).toBe(false);
  });
  it('refuses NaN', () => {
    const cube = getSolid('cube');
    expect(canCut(cube, new Set(), Number.NaN)).toBe(false);
  });
});

describe('allowed cuts in any order', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: always end at V - 1 cuts and a net (${SEEDS} seeds)`, () => {
      const solid = getSolid(id);
      const need = solid.vertices.length - 1;
      const distinct = new Set<string>();
      for (let seed = 1; seed <= SEEDS; seed++) {
        const made = cutUntilStuck(solid, seededRng(seed * 7919 + id.length));
        expect(made).toHaveLength(need);
        const cuts = new Set(made);
        expect(cuts.size).toBe(need);
        expect(isNet(solid, cuts)).toBe(true);
        expect(isSpanningTree(solid, cuts)).toBe(true);
        for (let e = 0; e < solid.edges.length; e++) expect(canCut(solid, cuts, e)).toBe(false);
        // on the way there the faces never came apart and it was never yet a net
        const partial = new Set<number>();
        for (const e of made) {
          expect(isNet(solid, partial)).toBe(false);
          partial.add(e);
          expect(isConnected(solid, partial)).toBe(true);
        }
        distinct.add([...cuts].sort((a, b) => a - b).join(','));
      }
      expect(distinct.size).toBeGreaterThan(SEEDS / 4);
    });
  }
});

describe('isNet', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: false for too few cuts, too many, a loose face and ids out of range`, () => {
      const solid = getSolid(id);
      const E = solid.edges.length;
      const need = cutsNeeded(solid);
      const net = cutUntilStuck(solid, seededRng(11));
      expect(isNet(solid, new Set(net))).toBe(true);
      expect(isNet(solid, new Set())).toBe(false);
      expect(isNet(solid, new Set(net.slice(0, need - 1)))).toBe(false);
      // one more cut than a net
      const extra = [...Array(E).keys()].find((e) => !net.includes(e))!;
      expect(isNet(solid, new Set([...net, extra]))).toBe(false);
      // V - 1 cuts that free face 0: all its sides, then others up to the number
      const loose = new Set(solid.faceEdges[0]!);
      for (let e = 0; e < E && loose.size < need; e++) loose.add(e);
      expect(loose.size).toBe(need);
      expect(isNet(solid, loose)).toBe(false);
      expect(isSpanningTree(solid, loose)).toBe(false);
      // the right number, one id out of range
      for (const bad of [-1, E, E + 5]) {
        expect(isNet(solid, new Set([...net.slice(0, need - 1), bad]))).toBe(false);
      }
    });
  }

  // Was a doubt (fixed in T00, 2026-12-18): as for canCut. V - 2 real cuts and one id that is no edge made the size right and
  // leave the faces joined, so the answer is "a net" although a ring of faces is left.
  it('false when one of the ids is not a whole number', () => {
    const cube = getSolid('cube');
    const net = cutUntilStuck(cube, seededRng(3));
    expect(isNet(cube, new Set([...net.slice(0, 6), 0.5]))).toBe(false);
  });
  it('false when one of the ids is NaN', () => {
    const cube = getSolid('cube');
    const net = cutUntilStuck(cube, seededRng(3));
    expect(isNet(cube, new Set([...net.slice(0, 6), Number.NaN]))).toBe(false);
  });
});

describe('cutsFromJoined', () => {
  it('is every edge not joined', () => {
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      const net = new Set(cutUntilStuck(solid, seededRng(5)));
      const joined = new Set<number>();
      for (const e of solid.edges) if (!net.has(e.id)) joined.add(e.id);
      expect(joined.size).toBe(solid.faces.length - 1);
      expect(cutsFromJoined(solid, joined)).toEqual(net);
      expect(cutsFromJoined(solid, new Set()).size).toBe(solid.edges.length);
    }
  });
});

describe('buildTree', () => {
  for (const id of SOLID_IDS) {
    const solid = getSolid(id);
    const F = solid.faces.length;

    it(`${id}: null when the cuts are not a net`, () => {
      const net = cutUntilStuck(solid, seededRng(21));
      expect(buildTree(solid, new Set())).toBeNull();
      expect(buildTree(solid, new Set(net.slice(1)))).toBeNull();
      expect(buildTree(solid, new Set(net.slice(1)), 0)).toBeNull();
      const loose = new Set(solid.faceEdges[0]!);
      for (let e = 0; e < solid.edges.length && loose.size < cutsNeeded(solid); e++) loose.add(e);
      expect(buildTree(solid, loose)).toBeNull();
    });

    it(`${id}: a consistent tree whose default root keeps the deepest face nearest`, () => {
      const nets: Set<number>[] = [classicCuts(solid)];
      for (let seed = 1; seed <= 12; seed++) nets.push(new Set(cutUntilStuck(solid, seededRng(seed * 131 + 17))));
      for (const cuts of nets) {
        // the greatest depth from every possible root, by this file's own walk
        const reach: number[] = [];
        for (let root = 0; root < F; root++) reach.push(Math.max(...depthsFrom(solid, cuts, root)));
        const roots = [undefined, 0, F - 1, Math.floor(F / 2)];
        for (const root of roots) {
          const tree = buildTree(solid, cuts, root);
          expect(tree).not.toBeNull();
          if (!tree) continue;
          if (root !== undefined) expect(tree.root).toBe(root);
          else expect(reach[tree.root]).toBe(Math.min(...reach));
          expect(tree.parent).toHaveLength(F);
          expect(tree.hinge).toHaveLength(F);
          expect(tree.depth).toHaveLength(F);
          expect(tree.order).toHaveLength(F);
          expect(new Set(tree.order).size).toBe(F);
          expect(tree.order[0]).toBe(tree.root);
          expect(tree.parent[tree.root]).toBe(-1);
          expect(tree.hinge[tree.root]).toBe(-1);
          expect(tree.depth[tree.root]).toBe(0);
          const independent = depthsFrom(solid, cuts, tree.root);
          expect([...tree.depth]).toEqual(independent);
          expect(tree.maxDepth).toBe(Math.max(...independent));
          expect(tree.maxDepth).toBe(reach[tree.root]);
          const position = new Array<number>(F).fill(-1);
          tree.order.forEach((f, i) => {
            position[f] = i;
          });
          const hinges = new Set<number>();
          for (let f = 0; f < F; f++) {
            if (f === tree.root) continue;
            const p = tree.parent[f]!;
            const h = tree.hinge[f]!;
            expect(p).toBeGreaterThanOrEqual(0);
            expect(position[p]).toBeLessThan(position[f]!);
            expect(tree.depth[f]).toBe(tree.depth[p]! + 1);
            const edge = solid.edges[h]!;
            expect(cuts.has(h)).toBe(false);
            expect([edge.f0, edge.f1].sort()).toEqual([f, p].sort());
            hinges.add(h);
          }
          // the hinges are exactly the joined edges
          expect(hinges).toEqual(new Set(solid.edges.map((e) => e.id).filter((e) => !cuts.has(e))));
        }
      }
    });
  }

  it('gives the same tree on every call', () => {
    const solid = getSolid('icosidodecahedron');
    const cuts = classicCuts(solid);
    expect(buildTree(solid, cuts)).toEqual(buildTree(solid, cuts));
  });
});

describe('countCuttings', () => {
  it('gives the known numbers for the Platonic solids', () => {
    expect(countCuttings(getSolid('tetrahedron'))).toBe(16n);
    expect(countCuttings(getSolid('cube'))).toBe(384n);
    expect(countCuttings(getSolid('octahedron'))).toBe(384n);
    expect(countCuttings(getSolid('dodecahedron'))).toBe(5184000n);
    expect(countCuttings(getSolid('icosahedron'))).toBe(5184000n);
  });

  it('agrees between duals', () => {
    expect(countCuttings(getSolid('cube'))).toBe(countCuttings(getSolid('octahedron')));
    expect(countCuttings(getSolid('dodecahedron'))).toBe(countCuttings(getSolid('icosahedron')));
  });

  it('gives the known numbers for the Archimedean solids', () => {
    expect(countCuttings(getSolid('cuboctahedron'))).toBe(331776n);
    expect(countCuttings(getSolid('icosidodecahedron'))).toBe(208971104256000n);
    expect(countCuttings(getSolid('truncated-icosahedron'))).toBe(375291866372898816000n);
    expect(countCuttings(getSolid('rhombicuboctahedron'))).toBe(301056000000n);
  });

  it('equals the spanning trees of the corner graph, counted another way (a plane graph and its dual)', () => {
    // the three primes multiply to more than 10^36, far above any of the counts, so agreeing
    // modulo each of them is agreeing
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      const count = countCuttings(solid);
      expect(count > 0n, id).toBe(true);
      for (const p of PRIMES) expect(count % p, id).toBe(countCornerTreesMod(solid, p));
    }
  });

  for (const id of ['tetrahedron', 'cube', 'octahedron'] as const) {
    it(`${id}: equals a brute-force count over every choice of V - 1 edges`, () => {
      const solid = getSolid(id);
      let nets = 0;
      let agree = true;
      for (const pick of combinations(solid.edges.length, cutsNeeded(solid))) {
        const cuts = new Set(pick);
        const yes = isNet(solid, cuts);
        if (yes !== isSpanningTree(solid, cuts)) agree = false;
        if (yes !== (buildTree(solid, cuts) !== null)) agree = false;
        if (yes) nets++;
      }
      expect(agree).toBe(true);
      expect(BigInt(nets)).toBe(countCuttings(solid));
    });
  }
});
