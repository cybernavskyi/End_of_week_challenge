// The slow way to the shortest net: every arrangement there is, each pulled tight on its own. It shares no code
// with the solver, which is the point. Used by the proof page and by tests/unit/steiner.test.ts.

import type { Vec2 } from '../contracts';
import { mulberry } from '../core/rng';

export type Edge = [number, number];

/** Pins anywhere in the square the game uses, at least `gap` apart; nothing else is asked of them. */
export function scatter(n: number, seed: number, gap = 1.3): Vec2[] {
  const r = mulberry(seed);
  const pins: Vec2[] = [];
  while (pins.length < n) {
    const p = { x: r() * 8.8 - 4.4, y: r() * 8.8 - 4.4 };
    if (pins.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= gap)) pins.push(p);
  }
  return pins;
}

/** Every full topology over the pins, as edge lists; junctions are numbered from n. There are 1 * 3 * 5 * ... * (2n - 5). */
export function* topologies(n: number): Generator<Edge[]> {
  function* grow(edges: Edge[], p: number): Generator<Edge[]> {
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
export function relaxed(pins: readonly Vec2[], edges: readonly Edge[]): { length: number; at: Vec2[] } {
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
