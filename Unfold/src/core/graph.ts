// Cuts as a graph question (architecture 3): the faces are nodes, the joined edges are links.
import { type Cuts, type FaceTree, type Solid } from '../contracts';

/** How many cuts turn this solid into a net: one fewer than its corners. */
export function cutsNeeded(solid: Solid): number {
  return solid.vertices.length - 1;
}

/** The faces reachable from face 0 over joined edges, treating `alsoCut` as cut. */
function reachable(solid: Solid, cuts: Cuts, alsoCut = -1): number {
  const seen = new Uint8Array(solid.faces.length);
  const stack = [0];
  seen[0] = 1;
  let count = 1;
  while (stack.length > 0) {
    const f = stack.pop()!;
    for (const e of solid.faceEdges[f]!) {
      if (e === alsoCut || cuts.has(e)) continue;
      const edge = solid.edges[e]!;
      const g = edge.f0 === f ? edge.f1 : edge.f0;
      if (seen[g] === 0) {
        seen[g] = 1;
        count++;
        stack.push(g);
      }
    }
  }
  return count;
}

/** True while every face is still joined to the rest. */
export function isConnected(solid: Solid, cuts: Cuts): boolean {
  return reachable(solid, cuts) === solid.faces.length;
}

/** A cut is allowed when the edge is still joined and no piece falls off without it. */
export function canCut(solid: Solid, cuts: Cuts, edgeId: number): boolean {
  if (!Number.isInteger(edgeId) || edgeId < 0 || edgeId >= solid.edges.length || cuts.has(edgeId)) return false;
  return reachable(solid, cuts, edgeId) === solid.faces.length;
}

/** The cuts make a net when the joined edges are a spanning tree of the faces. */
export function isNet(solid: Solid, cuts: Cuts): boolean {
  if (cuts.size !== cutsNeeded(solid)) return false;
  for (const e of cuts) if (!Number.isInteger(e) || e < 0 || e >= solid.edges.length) return false;
  return isConnected(solid, cuts);
}

/** Every edge that is not one of `joined`. */
export function cutsFromJoined(solid: Solid, joined: ReadonlySet<number>): Set<number> {
  const cuts = new Set<number>();
  for (const edge of solid.edges) if (!joined.has(edge.id)) cuts.add(edge.id);
  return cuts;
}

/** Breadth-first distances from `from` over joined edges, and the face found last. */
function sweep(solid: Solid, cuts: Cuts, from: number): { dist: number[]; parent: number[]; hinge: number[]; order: number[] } {
  const n = solid.faces.length;
  const dist = new Array<number>(n).fill(-1);
  const parent = new Array<number>(n).fill(-1);
  const hinge = new Array<number>(n).fill(-1);
  const order: number[] = [from];
  dist[from] = 0;
  for (let head = 0; head < order.length; head++) {
    const f = order[head]!;
    for (const e of solid.faceEdges[f]!) {
      if (cuts.has(e)) continue;
      const edge = solid.edges[e]!;
      const g = edge.f0 === f ? edge.f1 : edge.f0;
      if (dist[g] === -1) {
        dist[g] = dist[f]! + 1;
        parent[g] = f;
        hinge[g] = e;
        order.push(g);
      }
    }
  }
  return { dist, parent, hinge, order };
}

/**
 * The tree of a net, hanging from `root`, or from the centre of the tree when no root is given
 * (the face that keeps the longest chain of hinges shortest). Null when the cuts are not a net.
 */
export function buildTree(solid: Solid, cuts: Cuts, root?: number): FaceTree | null {
  if (!isNet(solid, cuts)) return null;
  let from = root;
  if (from === undefined) {
    // the middle of a longest path: two sweeps find its ends
    const first = sweep(solid, cuts, 0);
    const endA = first.order[first.order.length - 1]!;
    const second = sweep(solid, cuts, endA);
    let walk = second.order[second.order.length - 1]!;
    const steps = Math.floor(second.dist[walk]! / 2);
    for (let i = 0; i < steps; i++) walk = second.parent[walk]!;
    from = walk;
  }
  const s = sweep(solid, cuts, from);
  let maxDepth = 0;
  for (const d of s.dist) maxDepth = Math.max(maxDepth, d);
  return { root: from, parent: s.parent, hinge: s.hinge, depth: s.dist, order: s.order, maxDepth };
}

/**
 * The number of ways to cut the solid open: the spanning trees of its face graph, by Kirchhoff's
 * matrix-tree theorem. Exact: the determinant is found by fraction-free elimination in BigInt.
 */
export function countCuttings(solid: Solid): bigint {
  const n = solid.faces.length - 1; // the Laplacian with its last row and column removed
  if (n === 0) return 1n;
  const m: bigint[][] = [];
  for (let i = 0; i < n; i++) m.push(new Array<bigint>(n).fill(0n));
  for (const edge of solid.edges) {
    const { f0, f1 } = edge;
    if (f0 < n) m[f0]![f0]! += 1n;
    if (f1 < n) m[f1]![f1]! += 1n;
    if (f0 < n && f1 < n) {
      m[f0]![f1]! -= 1n;
      m[f1]![f0]! -= 1n;
    }
  }
  // Bareiss elimination: every division is exact
  let sign = 1n;
  let previous = 1n;
  for (let k = 0; k < n - 1; k++) {
    if (m[k]![k] === 0n) {
      let swap = -1;
      for (let i = k + 1; i < n; i++) {
        if (m[i]![k] !== 0n) {
          swap = i;
          break;
        }
      }
      if (swap < 0) return 0n;
      const row = m[k]!;
      m[k] = m[swap]!;
      m[swap] = row;
      sign = -sign;
    }
    for (let i = k + 1; i < n; i++) {
      for (let j = k + 1; j < n; j++) {
        m[i]![j] = (m[i]![j]! * m[k]![k]! - m[i]![k]! * m[k]![j]!) / previous;
      }
    }
    previous = m[k]![k]!;
  }
  return sign * m[n - 1]![n - 1]!;
}
