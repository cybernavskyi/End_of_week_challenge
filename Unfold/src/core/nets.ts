// Ready-made nets: the classic one of each solid and random ones (architecture 2, step 6).
import { type Rng, type Solid } from '../contracts';
import { buildTree, cutsFromJoined } from './graph';
import { findOverlaps, flattenNet } from './unfold';

/** A small seeded generator (mulberry32), for tests and for Shuffle. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How many pairs of faces overlap in the net these cuts make; Infinity when they make none. */
export function overlapCount(solid: Solid, cuts: ReadonlySet<number>): number {
  const tree = buildTree(solid, cuts);
  if (!tree) return Infinity;
  return findOverlaps(flattenNet(solid, tree)).length;
}

/** The joined edges of a breadth-first walk over the faces from `root`: a flower round the root. */
function flower(solid: Solid, root: number, pick?: Rng): Set<number> {
  const joined = new Set<number>();
  const seen = new Uint8Array(solid.faces.length);
  const queue = [root];
  seen[root] = 1;
  for (let head = 0; head < queue.length; head++) {
    const f = queue[head]!;
    const sides = [...solid.faceEdges[f]!];
    if (pick) shuffle(sides, pick);
    for (const e of sides) {
      const edge = solid.edges[e]!;
      const g = edge.f0 === f ? edge.f1 : edge.f0;
      if (seen[g] === 0) {
        seen[g] = 1;
        joined.add(e);
        queue.push(g);
      }
    }
  }
  return joined;
}

function shuffle<T>(items: T[], rng: Rng): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = items[i]!;
    items[i] = items[j]!;
    items[j] = t;
  }
}

/** A tree grown one random frontier edge at a time (Prim with random weights): bushy, seldom overlapping. */
function grown(solid: Solid, rng: Rng): Set<number> {
  const joined = new Set<number>();
  const seen = new Uint8Array(solid.faces.length);
  const start = Math.floor(rng() * solid.faces.length);
  seen[start] = 1;
  const frontier: number[] = [...solid.faceEdges[start]!];
  let count = 1;
  while (count < solid.faces.length && frontier.length > 0) {
    const i = Math.floor(rng() * frontier.length);
    const e = frontier[i]!;
    frontier[i] = frontier[frontier.length - 1]!;
    frontier.pop();
    const edge = solid.edges[e]!;
    const inside0 = seen[edge.f0] === 1;
    const inside1 = seen[edge.f1] === 1;
    if (inside0 && inside1) continue;
    const g = inside0 ? edge.f1 : edge.f0;
    seen[g] = 1;
    count++;
    joined.add(e);
    for (const next of solid.faceEdges[g]!) if (next !== e) frontier.push(next);
  }
  return joined;
}

const classicCache = new Map<string, ReadonlySet<number>>();

/**
 * The classic net: a flower of faces round one face, as in a textbook (the cube's is the Latin
 * cross). The first root whose flower does not overlap is used.
 */
export function classicCuts(solid: Solid): Set<number> {
  const cached = classicCache.get(solid.id);
  if (cached) return new Set(cached);
  let best: Set<number> | null = null;
  let bestOverlaps = Infinity;
  for (let root = 0; root < solid.faces.length && bestOverlaps > 0; root++) {
    const cuts = cutsFromJoined(solid, flower(solid, root));
    const overlaps = overlapCount(solid, cuts);
    if (overlaps < bestOverlaps) {
      best = cuts;
      bestOverlaps = overlaps;
    }
  }
  const result = best ?? new Set<number>();
  classicCache.set(solid.id, result);
  return new Set(result);
}

/**
 * A random net. Tries random trees until one does not overlap; if none of `tries` is free of
 * overlap, the one with the fewest overlapping pairs is returned.
 */
export function randomCuts(solid: Solid, rng: Rng, tries = 120): Set<number> {
  let best: Set<number> | null = null;
  let bestOverlaps = Infinity;
  for (let i = 0; i < tries && bestOverlaps > 0; i++) {
    // mostly grown trees, which wander; every third a shuffled flower, which is the safest
    const joined = i % 3 === 2 ? flower(solid, Math.floor(rng() * solid.faces.length), rng) : grown(solid, rng);
    const cuts = cutsFromJoined(solid, joined);
    const overlaps = overlapCount(solid, cuts);
    if (overlaps < bestOverlaps) {
      best = cuts;
      bestOverlaps = overlaps;
    }
  }
  return best ?? classicCuts(solid);
}
