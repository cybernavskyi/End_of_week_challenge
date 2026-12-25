import { describe, expect, it } from 'vitest';
import type { Solution, Thorn, Vec2 } from '../../src/contracts';
import { hitsThorn, segDist } from '../../src/core/geom';
import { mulberry } from '../../src/core/rng';
import { solve } from '../../src/core/steiner';

const S3 = Math.sqrt(3);
const ring = (n: number, r: number, turn = 0.3): Vec2[] =>
  Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((2 * Math.PI * i) / n + turn), y: r * Math.sin((2 * Math.PI * i) / n + turn) }));

function scatter(n: number, seed: number, gap = 1.3): Vec2[] {
  const r = mulberry(seed);
  const pins: Vec2[] = [];
  while (pins.length < n) {
    const p = { x: r() * 8.8 - 4.4, y: r() * 8.8 - 4.4 };
    if (pins.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= gap)) pins.push(p);
  }
  return pins;
}

/** Every full topology over the pins, as edge lists; junctions are numbered from n. */
function* topologies(n: number): Generator<[number, number][]> {
  function* grow(edges: [number, number][], p: number): Generator<[number, number][]> {
    if (p === n) {
      yield edges;
      return;
    }
    const s = n + p - 2;
    for (let e = 0; e < edges.length; e++) {
      const [a, b] = edges[e]!;
      yield* grow([...edges.slice(0, e), ...edges.slice(e + 1), [a, s], [b, s], [p, s]], p + 1);
    }
  }
  yield* grow([[0, 1]], 2);
}

/** Shortest length of one topology by plain coordinate descent on a slightly smoothed length: slow, but shares nothing with the solver. */
function relaxed(pins: readonly Vec2[], edges: readonly [number, number][]): { length: number; at: Vec2[] } {
  const n = pins.length;
  const at = [...pins.map((p) => ({ ...p })), ...Array.from({ length: n - 2 }, (_, i) => ({ x: 0.01 * i, y: 0.013 * i }))];
  const near = at.map((_, i) => edges.filter((e) => e.includes(i)).map(([a, b]) => (a === i ? b : a)));
  for (let sweep = 0; sweep < 1500; sweep++) {
    const soft = Math.max(1e-12, 0.1 * 0.97 ** sweep);
    for (let j = n; j < at.length; j++) {
      let [sx, sy, sw] = [0, 0, 0];
      for (const q of near[j]!) {
        const w = 1 / Math.sqrt((at[q]!.x - at[j]!.x) ** 2 + (at[q]!.y - at[j]!.y) ** 2 + soft * soft);
        sx += w * at[q]!.x;
        sy += w * at[q]!.y;
        sw += w;
      }
      at[j] = { x: sx / sw, y: sy / sw };
    }
  }
  return { at, length: edges.reduce((s, [a, b]) => s + Math.hypot(at[a]!.x - at[b]!.x, at[a]!.y - at[b]!.y), 0) };
}

/** Would the soap rest in this relaxed tree? Nodes with no film between them count as one point. */
function stands(n: number, at: readonly Vec2[], edges: readonly [number, number][]): boolean {
  const spot = at.map((_, i) => i);
  const short = ([a, b]: [number, number]) => Math.hypot(at[a]!.x - at[b]!.x, at[a]!.y - at[b]!.y) < 5e-3;
  for (const [a, b] of edges.filter(short)) {
    const [from, to] = [Math.max(spot[a]!, spot[b]!), Math.min(spot[a]!, spot[b]!)];
    spot.forEach((q, i) => { if (q === from) spot[i] = to; });
  }
  return at.every((_, i) => {
    if (spot[i] !== i) return true;
    if (i >= n && spot.filter((q) => q === i).length > 1) return false;
    const out = edges.filter((e) => !short(e)).flatMap(([a, b]) => (spot[a] === i ? [b] : spot[b] === i ? [a] : []));
    const turn = out.map((q) => Math.atan2(at[q]!.y - at[i]!.y, at[q]!.x - at[i]!.x));
    return turn.every((u, j) => turn.every((v, k) => k <= j || Math.cos(u - v) < -0.49));
  });
}

function checkShape(pins: readonly Vec2[], s: Solution): void {
  expect(s.nodes.slice(0, pins.length)).toEqual(pins.map(({ x, y }) => ({ x, y })));
  expect(s.nodes.length).toBe(pins.length + s.junctions);
  expect(s.edges.length).toBe(s.nodes.length - 1);
  const sum = s.edges.reduce((t, [a, b]) => t + Math.hypot(s.nodes[a]!.x - s.nodes[b]!.x, s.nodes[a]!.y - s.nodes[b]!.y), 0);
  expect(sum).toBeCloseTo(s.length, 9);
  const seen = new Set([0]);
  for (let i = 0; i < s.nodes.length; i++) for (const [a, b] of s.edges) if (seen.has(a) || seen.has(b)) seen.add(a).add(b);
  expect(seen.size).toBe(s.nodes.length);
  s.nodes.forEach((o, i) => {
    const u = s.edges.filter((e) => e.includes(i)).map(([a, b]) => {
      const q = s.nodes[a === i ? b : a]!;
      const l = Math.hypot(q.x - o.x, q.y - o.y);
      return { x: (q.x - o.x) / l, y: (q.y - o.y) / l };
    });
    if (i >= pins.length) expect(u.length).toBe(3);
    for (let a = 0; a < u.length; a++) for (let b = a + 1; b < u.length; b++) {
      const angle = (Math.acos(Math.max(-1, Math.min(1, u[a]!.x * u[b]!.x + u[a]!.y * u[b]!.y))) * 180) / Math.PI;
      if (i >= pins.length) expect(Math.abs(angle - 120)).toBeLessThan(0.3);
      else expect(angle).toBeGreaterThan(119.7);
    }
  });
}

describe('solve: published answers', () => {
  const cases: [string, Vec2[], number, number][] = [
    ['two pins', [{ x: 0, y: 0 }, { x: 3, y: 4 }], 5, 0],
    ['equilateral triangle, side 1', ring(3, 1 / S3), S3, 1],
    ['3-4-5 triangle', [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 0, y: 4 }], Math.sqrt(25 + 12 * S3), 1],
    ['flat triangle, no junction', [{ x: -3, y: 0 }, { x: 0, y: 0.5 }, { x: 3, y: 0 }], 2 * Math.hypot(3, 0.5), 0],
    ['unit square', ring(4, Math.SQRT1_2), 1 + S3, 2],
    ['regular pentagon, side 1', ring(5, 0.5 / Math.sin(Math.PI / 5)), 3.8911568, 3],
    ['regular hexagon, side 1', ring(6, 1), 5, 0],
    ['oblong 1 by 1.35', [{ x: 0, y: 0 }, { x: 1.35, y: 0 }, { x: 1.35, y: 1 }, { x: 0, y: 1 }], 1.35 + S3, 2],
    ['hexagon with its centre', [...ring(6, 1), { x: 0, y: 0 }], 3 * S3, 3],
  ];
  it.each(cases)('%s', (_name, pins, length, junctions) => {
    const s = solve(pins)!;
    expect(Math.abs(s.length - length)).toBeLessThan(length * 2e-6);
    expect(s.junctions).toBe(junctions);
    checkShape(pins, s);
  });
});

describe('solve: a junction next to a pin', () => {
  const bent = (degrees: number): Vec2[] => {
    const a = (degrees * Math.PI) / 360;
    return [{ x: 0, y: 0 }, { x: 3 * Math.cos(a), y: 3 * Math.sin(a) }, { x: 3 * Math.cos(a), y: -3 * Math.sin(a) }];
  };
  it.each([[118, 1], [119.8, 1], [120, 0], [120.2, 0], [125, 0]])('three pins at %f degrees', (degrees, junctions) => {
    const s = solve(bent(degrees));
    expect(s?.junctions).toBe(junctions);
    // Law of cosines form of the Fermat length: sqrt((a2+b2+c2)/2 + 2 sqrt3 area)
    const w = (degrees * Math.PI) / 180;
    const c2 = 18 - 18 * Math.cos(w);
    const fermat = Math.sqrt((18 + c2) / 2 + S3 * 9 * Math.sin(w));
    expect(s!.length).toBeCloseTo(degrees < 120 ? fermat : 6, 5);
  });
});

describe('solve: against brute force', () => {
  it.each([[5, 8, 15], [6, 4, 105]])('%i pins, all topologies', (n, boards, count) => {
    for (let b = 0; b < boards; b++) {
      const pins = scatter(n, 100 * n + b);
      let best = Infinity;
      let seen = 0;
      for (const t of topologies(n)) {
        seen++;
        best = Math.min(best, relaxed(pins, t).length);
      }
      expect(seen).toBe(count);
      const s = solve(pins)!;
      expect(Math.abs(s.length / best - 1)).toBeLessThan(5e-6);
    }
  });

  it('does not depend on the order of the pins', () => {
    for (let b = 0; b < 10; b++) {
      const pins = scatter(9, 900 + b);
      expect(Math.abs(solve(pins)!.length / solve([...pins].reverse())!.length - 1)).toBeLessThan(3e-6);
    }
  });

  it('gives resting nets for 3 to 10 pins', () => {
    for (let n = 3; n <= 10; n++) for (let b = 0; b < 6; b++) {
      const pins = scatter(n, 31 * n + b);
      checkShape(pins, solve(pins)!);
    }
  });
});

describe('solve: thorns', () => {
  const square: Vec2[] = [{ x: -2, y: -2 }, { x: 2, y: -2 }, { x: 2, y: 2 }, { x: -2, y: 2 }];
  const oblong: Vec2[] = [{ x: -2.7, y: -2 }, { x: 2.7, y: -2 }, { x: 2.7, y: 2 }, { x: -2.7, y: 2 }];

  it('ignores a thorn that is not in the way', () => {
    expect(solve(square, [{ x: 0, y: 1.6, r: 0.4 }])!.length).toBeCloseTo(4 * (1 + S3), 6);
  });

  it('takes the second net when the first is blocked', () => {
    // The best net's junctions lie at (+-(2.7 - 2/sqrt3), 0); the thorn stands on its film to the corner (2.7, 2).
    // The other net's junctions lie at (0, +-(2 - 2.7/sqrt3)), and its films pass 0.6 from the thorn.
    const thorn: Thorn = { x: 2.1, y: 0.96, r: 0.3 };
    const free = solve(oblong)!;
    expect(free.length).toBeCloseTo(5.4 + 4 * S3, 6);
    const s = solve(oblong, [thorn])!;
    expect(s.length).toBeCloseTo(4 + 5.4 * S3, 5);
    expect(s.edges.every(([a, b]) => segDist(thorn, s.nodes[a]!, s.nodes[b]!) > thorn.r)).toBe(true);
  });

  it('says so when nothing can rest there', () => {
    expect(solve(square, [{ x: 0, y: 0, r: 0.4 }])).toBeNull();
    expect(solve([square[0]!, square[1]!], [{ x: 0, y: -2, r: 0.4 }])).toBeNull();
  });

  it.each([[5, 1, 60], [6, 2, 25]])('is the shortest resting net clear of the thorns over all topologies (%i pins, %i thorns)', (n, count, boards) => {
    let moved = 0;
    let none = 0;
    for (let b = 0; b < boards; b++) {
      const pins = scatter(n, 4000 + b);
      const free = solve(pins)!;
      const thorns: Thorn[] = free.edges
        .map(([i, j]) => ({ x: (free.nodes[i]!.x + free.nodes[j]!.x) / 2, y: (free.nodes[i]!.y + free.nodes[j]!.y) / 2, r: 0.35 }))
        .filter((t) => pins.every((p) => Math.hypot(p.x - t.x, p.y - t.y) >= 0.8))
        .slice(0, count);
      let best = Infinity;
      for (const t of topologies(n)) {
        const { length, at } = relaxed(pins, t);
        if (length < best && t.every(([p, q]) => !hitsThorn(at[p]!, at[q]!, thorns)) && stands(n, at, t)) best = length;
      }
      const s = solve(pins, thorns);
      if (!s) {
        none++;
        expect(best).toBe(Infinity);
        continue;
      }
      if (s.length > free.length * 1.0001) moved++;
      checkShape(pins, s);
      expect(Math.abs(s.length / best - 1)).toBeLessThan(5e-6);
      expect(solve(pins, thorns, (s.length / free.length) * 1.001)!.length).toBeCloseTo(s.length, 5);
      if (s.length > free.length * 1.002) expect(solve(pins, thorns, (s.length / free.length) * 0.999)).toBeNull();
    }
    expect(moved).toBeGreaterThan(1);
    if (n === 5) expect(none).toBeGreaterThan(0);
  });
});
