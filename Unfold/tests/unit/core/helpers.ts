// Shared helpers for the core tests. Everything here is written independently of src/core's own
// algorithms, so that a test compares two different ways of reaching an answer.
import { type Cuts, type FlatNet, type Rng, type Solid, type Vec2 } from '../../../src/contracts';
import { canCut } from '../../../src/core';

export const DEG = 180 / Math.PI;

/** The ids 0..n-1 in a random order. */
export function shuffled(n: number, rng: Rng): number[] {
  const ids = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = ids[i]!;
    ids[i] = ids[j]!;
    ids[j] = t;
  }
  return ids;
}

/** Make allowed cuts in a random order until no cut is allowed. Returns the cuts in the order made. */
export function cutUntilStuck(solid: Solid, rng: Rng): number[] {
  const cuts = new Set<number>();
  const made: number[] = [];
  let progress = true;
  while (progress) {
    progress = false;
    for (const e of shuffled(solid.edges.length, rng)) {
      if (canCut(solid, cuts, e)) {
        cuts.add(e);
        made.push(e);
        progress = true;
      }
    }
  }
  return made;
}

/** Independent of graph.ts: the joined edges form a spanning tree of the faces (union-find). */
export function isSpanningTree(solid: Solid, cuts: Cuts): boolean {
  const n = solid.faces.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    let r = x;
    while (parent[r]! !== r) r = parent[r]!;
    return r;
  };
  let joined = 0;
  for (const edge of solid.edges) {
    if (cuts.has(edge.id)) continue;
    const a = find(edge.f0);
    const b = find(edge.f1);
    if (a === b) return false; // a ring of faces
    parent[a] = b;
    joined++;
  }
  return joined === n - 1;
}

/** Every way to choose k of 0..n-1, in lexicographic order. */
export function* combinations(n: number, k: number): Generator<number[]> {
  if (k > n) return;
  const pick = Array.from({ length: k }, (_, i) => i);
  for (;;) {
    yield [...pick];
    let i = k - 1;
    while (i >= 0 && pick[i]! === n - k + i) i--;
    if (i < 0) return;
    pick[i] = pick[i]! + 1;
    for (let j = i + 1; j < k; j++) pick[j] = pick[j - 1]! + 1;
  }
}

export function signedArea(p: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    sum += a[0] * b[1] - a[1] * b[0];
  }
  return sum / 2;
}

/**
 * The area two convex counter-clockwise polygons share, by Sutherland-Hodgman clipping. Independent
 * of the separating-axis test in unfold.ts.
 */
export function intersectionArea(subject: readonly Vec2[], clip: readonly Vec2[]): number {
  let out: Vec2[] = [...subject];
  for (let i = 0; i < clip.length && out.length > 0; i++) {
    const a = clip[i]!;
    const b = clip[(i + 1) % clip.length]!;
    const side = (p: Vec2): number => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j]!;
      const q = input[(j + 1) % input.length]!;
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) {
        const t = sp / (sp - sq);
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
  }
  return out.length < 3 ? 0 : Math.abs(signedArea(out));
}

export type Lattice = 'square' | 'triangular';
export type LatticePoint = readonly [number, number];

/**
 * The corners of a flat net of squares or of triangles as whole-number lattice coordinates,
 * measured from the root face's first corner along its first edge. `error` is how far the worst
 * corner was from a lattice point before rounding.
 */
export function latticeFaces(net: FlatNet, lattice: Lattice): { faces: LatticePoint[][]; error: number } {
  const origin = net.polygons[net.tree.root]![0]!;
  let error = 0;
  const faces = net.polygons.map((poly) =>
    poly.map((p): LatticePoint => {
      const x = p[0] - origin[0];
      const y = p[1] - origin[1];
      const b = lattice === 'square' ? y : y / (Math.sqrt(3) / 2);
      const a = lattice === 'square' ? x : x - b / 2;
      const ra = Math.round(a);
      const rb = Math.round(b);
      error = Math.max(error, Math.abs(a - ra), Math.abs(b - rb));
      return [ra, rb];
    }),
  );
  return { faces, error };
}

/** A string that is the same for two lattice shapes exactly when one is a turn or a mirror image of the other. */
export function canonicalShape(faces: readonly (readonly LatticePoint[])[], lattice: Lattice): string {
  const order = lattice === 'square' ? 4 : 6;
  const turn = (p: LatticePoint): LatticePoint => (lattice === 'square' ? [-p[1], p[0]] : [-p[1], p[0] + p[1]]);
  let best: string | null = null;
  for (const mirror of [false, true]) {
    for (let k = 0; k < order; k++) {
      const mapped = faces.map((face) =>
        face.map((p) => {
          let q: LatticePoint = mirror ? [p[1], p[0]] : p;
          for (let i = 0; i < k; i++) q = turn(q);
          return q;
        }),
      );
      let minA = Infinity;
      let minB = Infinity;
      for (const face of mapped) {
        for (const p of face) {
          minA = Math.min(minA, p[0]);
          minB = Math.min(minB, p[1]);
        }
      }
      const key = mapped
        .map((face) =>
          face
            .map((p) => `${p[0] - minA},${p[1] - minB}`)
            .sort()
            .join(' '),
        )
        .sort()
        .join('|');
      if (best === null || key < best) best = key;
    }
  }
  return best ?? '';
}

/** A unit square cell of the square lattice, as its four corners. */
export function cell(x: number, y: number): LatticePoint[] {
  return [
    [x, y],
    [x + 1, y],
    [x + 1, y + 1],
    [x, y + 1],
  ];
}
