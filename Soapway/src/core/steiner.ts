// The exact shortest net: Smith's branch and bound over full topologies.
//
// Every partial net is relaxed by Smith's iteration (hold the weights 1/length, solve the linear tree
// system, repeat). Each round also yields a proven lower bound: the tensions of the linear solution
// balance at every junction, so scaled to at most 1 they are a feasible point of the dual problem.
// A branch is dropped on that bound only, never on a half-converged length.

import type { Solution, Thorn, Vec2 } from '../contracts';
import { dist, hitsThorn, pull } from './geom';

/** Relative slack of the bound: nets this close to each other count as equal. */
const SLACK = 1e-6;
/** With thorns: how far above the free optimum to look, in rounds, before looking everywhere. */
const CAPS = [1.005, 1.012, 1.025, 1.05, 1.1, 1.2, 1.45, Infinity];

/**
 * The shortest net the soap can rest in without touching a thorn; null if there is none, or none within
 * `limit` times the shortest net without thorns (looking far above that takes seconds from 8 pins on).
 */
export function solve(pins: readonly Vec2[], thorns: readonly Thorn[] = [], limit = Infinity): Solution | null {
  const n = pins.length;
  const nodes = pins.map((p) => ({ x: p.x, y: p.y }));
  if (n < 2) return { length: 0, nodes, edges: [], junctions: 0 };
  if (n === 2) {
    if (hitsThorn(nodes[0]!, nodes[1]!, thorns)) return null;
    return { length: dist(nodes[0]!, nodes[1]!), nodes, edges: [[0, 1]], junctions: 0 };
  }
  const free = new Search(nodes, []).run(spanningLength(nodes) * (1 + 1e-5));
  if (!free || !thorns.length || clears(free, thorns)) return free;
  for (const cap of CAPS) {
    const s = new Search(nodes, thorns).run(free.length * Math.min(cap, limit));
    if (s) return s;
    if (cap >= limit) break;
  }
  return null;
}

function clears(s: Solution, thorns: readonly Thorn[]): boolean {
  return s.edges.every(([a, b]) => !hitsThorn(s.nodes[a]!, s.nodes[b]!, thorns));
}

/** Length of the shortest net without junctions (Prim). */
function spanningLength(p: readonly Vec2[]): number {
  const gap = p.map((q) => dist(q, p[0]!));
  const done = p.map((_, i) => i === 0);
  let sum = 0;
  for (let k = 1; k < p.length; k++) {
    let pick = -1;
    for (let i = 0; i < p.length; i++) if (!done[i] && (pick < 0 || gap[i]! < gap[pick]!)) pick = i;
    sum += gap[pick]!;
    done[pick] = true;
    for (let i = 0; i < p.length; i++) gap[i] = Math.min(gap[i]!, dist(p[i]!, p[pick]!));
  }
  return sum;
}

class Search {
  private readonly n: number;
  /** nodes: pins 0..n-1, then junctions in the order they were made */
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  private readonly ea: Int32Array;
  private readonly eb: Int32Array;
  private edges = 0;
  private junctions = 0;
  private readonly used: Uint8Array;
  private bound = Infinity;
  private best: Solution | null = null;
  // scratch of relax()
  private readonly len: Float64Array;
  private readonly weight: Float64Array;
  private readonly diag: Float64Array;
  private readonly rx: Float64Array;
  private readonly ry: Float64Array;
  private readonly order: Int32Array;
  private readonly up: Int32Array;
  private readonly upEdge: Int32Array;
  private readonly adj: Int32Array;
  private readonly deg: Int32Array;
  /** results of relax() */
  private total = 0;
  private lower = 0;

  constructor(private readonly pins: readonly Vec2[], private readonly thorns: readonly Thorn[]) {
    const n = (this.n = pins.length);
    const nodes = 2 * n - 2;
    const f = () => new Float64Array(2 * n);
    const i = () => new Int32Array(2 * n);
    this.x = f();
    this.y = f();
    pins.forEach((p, k) => {
      this.x[k] = p.x;
      this.y[k] = p.y;
    });
    this.ea = i();
    this.eb = i();
    this.used = new Uint8Array(n);
    this.len = f();
    this.weight = f();
    this.diag = f();
    this.rx = f();
    this.ry = f();
    this.order = i();
    this.up = i();
    this.upEdge = i();
    this.adj = new Int32Array(3 * nodes);
    this.deg = i();
  }

  /** The shortest net below `cap`, or null. */
  run(cap: number): Solution | null {
    this.bound = cap * (1 - SLACK);
    const { x, y, n } = this;
    // The three pins farthest apart from each other start the tree.
    let a = 0;
    let b = 1;
    let most = -1;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const d = Math.hypot(x[i]! - x[j]!, y[i]! - y[j]!);
      if (d > most) [most, a, b] = [d, i, j];
    }
    this.ea[0] = a;
    this.eb[0] = b;
    this.edges = 1;
    this.used[a] = this.used[b] = 1;
    this.search(2);
    return this.best;
  }

  /** The unused pin farthest from the net so far: it raises the length soonest. */
  private farthest(): number {
    const { x, y, ea, eb } = this;
    let pick = -1;
    let most = -1;
    for (let p = 0; p < this.n; p++) {
      if (this.used[p]) continue;
      let near = Infinity;
      for (let e = 0; e < this.edges; e++) {
        const ax = x[ea[e]!]!;
        const ay = y[ea[e]!]!;
        const dx = x[eb[e]!]! - ax;
        const dy = y[eb[e]!]! - ay;
        const px = x[p]! - ax;
        const py = y[p]! - ay;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy + 1e-18)));
        const qx = px - t * dx;
        const qy = py - t * dy;
        near = Math.min(near, qx * qx + qy * qy);
      }
      if (near > most) {
        most = near;
        pick = p;
      }
    }
    return pick;
  }

  private search(k: number): void {
    const { n, x, y } = this;
    const p = this.farthest();
    const last = k + 1 === n;
    const count = this.edges;
    const j0 = this.junctions;
    const width = j0 + 1;
    const homeX = x.slice(n, n + j0);
    const homeY = y.slice(n, n + j0);
    const kids: { e: number; total: number; lower: number; x: Float64Array; y: Float64Array }[] = [];
    this.used[p] = 1;
    for (let e = 0; e < count; e++) {
      x.set(homeX, n);
      y.set(homeY, n);
      this.insert(p, e);
      if (last) {
        if (this.relax(400, true)) this.leaf();
      } else if (this.relax(60, false)) {
        kids.push({ e, total: this.total, lower: this.lower, x: x.slice(n, n + width), y: y.slice(n, n + width) });
      }
      this.remove(e);
    }
    kids.sort((a, b) => a.total - b.total);
    for (const kid of kids) {
      if (kid.lower >= this.bound) continue;
      this.insert(p, kid.e);
      x.set(kid.x, n);
      y.set(kid.y, n);
      this.search(k + 1);
      this.remove(kid.e);
    }
    this.used[p] = 0;
  }

  /** Joins pin p to the middle of edge e through a new junction. */
  private insert(p: number, e: number): void {
    const { x, y, ea, eb } = this;
    const a = ea[e]!;
    const b = eb[e]!;
    const s = this.n + this.junctions++;
    const dx = x[b]! - x[a]!;
    const dy = y[b]! - y[a]!;
    const t = Math.max(0.1, Math.min(0.9, ((x[p]! - x[a]!) * dx + (y[p]! - y[a]!) * dy) / (dx * dx + dy * dy + 1e-18)));
    const qx = x[a]! + t * dx;
    const qy = y[a]! + t * dy;
    x[s] = qx + 0.25 * (x[p]! - qx);
    y[s] = qy + 0.25 * (y[p]! - qy);
    eb[e] = s;
    ea[this.edges] = b;
    eb[this.edges] = s;
    ea[this.edges + 1] = p;
    eb[this.edges + 1] = s;
    this.edges += 2;
  }

  private remove(e: number): void {
    this.edges -= 2;
    this.eb[e] = this.ea[this.edges]!;
    this.junctions--;
  }

  /**
   * Relaxes the present tree. False: it is proven no shorter than the bound. True: shorter than the
   * bound (or undecided after `rounds`); with `fully`, also converged as far as `rounds` allow.
   */
  private relax(rounds: number, fully: boolean): boolean {
    const { n, x, y, ea, eb, len, weight, diag, rx, ry, order, up, upEdge, adj, deg } = this;
    const m = this.edges;
    const js = this.junctions;
    // adjacency of the junctions, then parents before children
    for (let j = 0; j < js; j++) deg[j] = 0;
    for (let e = 0; e < m; e++) {
      const a = ea[e]! - n;
      const b = eb[e]! - n;
      if (a >= 0) adj[3 * a + deg[a]!++] = e;
      if (b >= 0) adj[3 * b + deg[b]!++] = e;
      len[e] = Math.hypot(x[a + n]! - x[b + n]!, y[a + n]! - y[b + n]!);
    }
    let filled = 1;
    order[0] = 0;
    up[0] = -1;
    for (let i = 0; i < filled; i++) {
      const j = order[i]!;
      for (let d = 0; d < 3; d++) {
        const e = adj[3 * j + d]!;
        const o = ea[e]! === j + n ? eb[e]! - n : ea[e]! - n;
        if (o < 0 || o === up[j]) continue;
        up[o] = j;
        upEdge[o] = e;
        order[filled++] = o;
      }
    }
    for (let round = 1; round <= rounds; round++) {
      for (let j = 0; j < js; j++) diag[j] = rx[j] = ry[j] = 0;
      for (let e = 0; e < m; e++) {
        const w = 1 / Math.max(len[e]!, 1e-9);
        weight[e] = w;
        const a = ea[e]!;
        const b = eb[e]!;
        if (a >= n) diag[a - n]! += w;
        else {
          rx[b - n]! += w * x[a]!;
          ry[b - n]! += w * y[a]!;
        }
        if (b >= n) diag[b - n]! += w;
        else {
          rx[a - n]! += w * x[b]!;
          ry[a - n]! += w * y[b]!;
        }
      }
      for (let i = js - 1; i > 0; i--) {
        const j = order[i]!;
        const u = up[j]!;
        const w = weight[upEdge[j]!]!;
        const k = w / diag[j]!;
        diag[u]! -= k * w;
        rx[u]! += k * rx[j]!;
        ry[u]! += k * ry[j]!;
      }
      for (let i = 0; i < js; i++) {
        const j = order[i]!;
        const u = up[j]!;
        const w = u < 0 ? 0 : weight[upEdge[j]!]!;
        const ux = u < 0 ? 0 : x[u + n]!;
        const uy = u < 0 ? 0 : y[u + n]!;
        x[j + n] = (rx[j]! + w * ux) / diag[j]!;
        y[j + n] = (ry[j]! + w * uy) / diag[j]!;
      }
      let total = 0;
      let dual = 0;
      let most = 1;
      for (let e = 0; e < m; e++) {
        const dx = x[ea[e]!]! - x[eb[e]!]!;
        const dy = y[ea[e]!]! - y[eb[e]!]!;
        const l = Math.sqrt(dx * dx + dy * dy);
        const r = l * weight[e]!;
        if (r > most) most = r;
        total += l;
        dual += l * r;
        len[e] = l;
      }
      this.total = total;
      this.lower = dual / most;
      if (this.lower >= this.bound) return false;
      if (fully && this.thorns.length && round >= 12 && round % 6 === 0 && this.hopeless(total - this.lower)) return false;
      if (fully ? total - this.lower < 1e-10 * total : round >= 4 && total < this.bound) return true;
    }
    return true;
  }

  /**
   * With thorns most complete trees are of no use, and the useless ones converge slowest. True when this one
   * is close enough to rest to say so: two junctions are closing up (tension below 1 between them, so the
   * film has no length at rest and four films would meet in a point), or a film lies well inside a thorn.
   */
  private hopeless(gap: number): boolean {
    const { n, x, y, ea, eb, len, weight } = this;
    if (gap > 1e-3) return false;
    for (let e = 0; e < this.edges; e++) {
      const a = ea[e]!;
      const b = eb[e]!;
      if (a >= n && b >= n && len[e]! < 0.01 && len[e]! * weight[e]! < 0.98) {
        // unless both are closing up on one pin
        let shorts = 0;
        for (const j of [a - n, b - n]) for (let d = 0; d < 3; d++) if (len[this.adj[3 * j + d]!]! < 0.05) shorts++;
        if (shorts === 2) return true;
      }
    }
    if (gap > 1e-5) return false;
    for (const t of this.thorns) {
      for (let e = 0; e < this.edges; e++) {
        const ax = x[ea[e]!]!;
        const ay = y[ea[e]!]!;
        const dx = x[eb[e]!]! - ax;
        const dy = y[eb[e]!]! - ay;
        const k = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.y - ay) * dy) / (dx * dx + dy * dy + 1e-18)));
        if (Math.hypot(ax + k * dx - t.x, ay + k * dy - t.y) < t.r - 0.05) return true;
      }
    }
    return false;
  }

  private leaf(): void {
    if (this.total >= this.bound) return;
    const s = tidy(this.pins, this.x, this.y, this.ea, this.eb, this.edges);
    if (!s || s.length >= this.bound || !clears(s, this.thorns)) return;
    this.best = s;
    this.bound = s.length * (1 - SLACK);
  }
}

/** A tree under tidying: nodes, neighbours, and which nodes are still there (closed junctions are not). */
interface Tree {
  at: Vec2[];
  near: number[][];
  live: boolean[];
}

/** The tree with junction j closed up into its neighbour p. */
function closed(t: Tree, j: number, p: number): Tree {
  const near = t.near.map((q, i) => {
    if (i === j) return [];
    if (i === p) return [...q.filter((r) => r !== j), ...t.near[j]!.filter((r) => r !== p)];
    return q.map((r) => (r === j ? p : r));
  });
  return { at: t.at.map((q) => ({ ...q })), near, live: t.live.map((l, i) => l && i !== j) };
}

/** Moves the junctions (n and up) to rest, one at a time; returns the length. */
function rest(t: Tree, n: number): number {
  const { at, near, live } = t;
  for (let sweep = 0; sweep < 300; sweep++) {
    let moved = 0;
    for (let j = n; j < at.length; j++) {
      if (!live[j]) continue;
      let sx = 0;
      let sy = 0;
      let sw = 0;
      for (const q of near[j]!) {
        const w = 1 / Math.max(dist(at[q]!, at[j]!), 1e-12);
        sx += w * at[q]!.x;
        sy += w * at[q]!.y;
        sw += w;
      }
      const next = { x: sx / sw, y: sy / sw };
      moved = Math.max(moved, dist(next, at[j]!));
      at[j] = next;
    }
    if (moved < 1e-11) break;
  }
  let length = 0;
  near.forEach((qs, i) => {
    for (const q of qs) if (q > i) length += dist(at[i]!, at[q]!);
  });
  return length;
}

/** Are all films at pin p, those longer than `from`, at least 120 degrees apart (the soap's own tolerance)? */
function holds({ at, near }: Tree, p: number, from: number): boolean {
  const q = near[p]!.filter((i) => dist(at[i]!, at[p]!) > from);
  return q.every((a, i) => q.every((b, k) => k <= i || pull(at[p]!, at[a]!, at[b]!) <= 1.002));
}

/**
 * Turns a relaxed full topology into a net: films of no length are closed up (a junction on a pin becomes
 * the pin), the rest is relaxed again. Null when the soap would not rest there.
 */
function tidy(
  pins: readonly Vec2[], x: Float64Array, y: Float64Array, ea: Int32Array, eb: Int32Array, count: number,
): Solution | null {
  const n = pins.length;
  const total = 2 * n - 2;
  const t: Tree = { at: [], near: [], live: [] };
  for (let i = 0; i < total; i++) {
    t.at.push({ x: x[i]!, y: y[i]! });
    t.near.push([]);
    t.live.push(true);
  }
  for (let e = 0; e < count; e++) {
    t.near[ea[e]!]!.push(eb[e]!);
    t.near[eb[e]!]!.push(ea[e]!);
  }
  // Closing every junction that can be closed for nothing may go one step too far when an angle is a shade under
  // 120 degrees; then only those are closed that leave their pin at rest.
  return net(close(t, n, false), n) ?? net(close(t, n, true), n);
}

/**
 * Closes junctions very near a pin into it whenever that costs nothing. It is tried rather than judged by the
 * distance, because a junction whose place is exactly on the pin creeps there without ever arriving.
 */
function close(start: Tree, n: number, strict: boolean): Tree {
  let t: Tree = { ...start, at: start.at.map((q) => ({ ...q })) };
  let length = rest(t, n);
  for (let j = n; j < t.at.length; j++) {
    const pin = t.near[j]!.find((q) => q < n && dist(t.at[q]!, t.at[j]!) < 0.05);
    if (pin === undefined) continue;
    const trial = closed(t, j, pin);
    const l = rest(trial, n);
    if (l > length * (1 + SLACK / 2) || (strict && !holds(trial, pin, 0.05))) continue;
    t = trial;
    length = l;
    j = n - 1; // others may have come next to the pin
  }
  return t;
}

/** The tree as a net, or null if the soap would not rest in it. */
function net(t: Tree, n: number): Solution | null {
  const { at, near, live } = t;
  const total = at.length;
  // A film of no length left over: four films in one point, or a junction on a pin that has a film too close by.
  for (let j = n; j < total; j++) if (near[j]!.some((q) => dist(at[q]!, at[j]!) < 2e-4)) return null;
  for (let p = 0; p < n; p++) if (!holds(t, p, 0)) return null;
  const nodes: Vec2[] = [];
  const index = new Map<number, number>();
  for (let i = 0; i < total; i++) {
    if (!live[i]) continue;
    index.set(i, nodes.length);
    nodes.push(at[i]!);
  }
  const edges: [number, number][] = [];
  let length = 0;
  for (const [i, k] of index) {
    for (const q of near[i]!) {
      if (q < i) continue;
      edges.push([k, index.get(q)!]);
      length += dist(at[i]!, at[q]!);
    }
  }
  return { length, nodes, edges, junctions: nodes.length - n };
}
