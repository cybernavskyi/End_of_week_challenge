// Boards from a spec: pins spread over the tray, thorns across the net you would want, pearl pins just off it.

import type { Anchor, Board, BoardSpec, Pin, Solution, Thorn, Vec2 } from '../contracts';
import { dist, hitsThorn, lerp, nearestT, segDist } from './geom';
import { SoapNet } from './net';
import { mix, mulberry, type Rng } from './rng';
import { solve } from './steiner';

/** Pins stay this far inside the tray. */
const REACH = 4.4;
const PIN_GAP = 1.3;
const THORN_R = [0.35, 0.6] as const;
const THORN_CLEAR = 0.45;
/** The best net keeps at least this far from every thorn. */
const GRAZE = 0.1;
const PEARL_OFF = [1.0, 2.2] as const;
/** With thorns, a net that takes in pearl pins must be longer than the best one by at least this share. */
const PEARL_COST = 4e-3;
/** A redrawn net counts as the best one within this share. */
const REPLAY_SLACK = 5e-4;

const LESSONS: Record<NonNullable<BoardSpec['lesson']>, Vec2[]> = {
  three: [{ x: -3, y: -2.1 }, { x: 3.2, y: -1.7 }, { x: -0.3, y: 3.1 }],
  four: [{ x: -2.6, y: -2.6 }, { x: 2.6, y: -2.6 }, { x: 2.6, y: 2.6 }, { x: -2.6, y: 2.6 }],
  oblong: [{ x: -3.24, y: -2.4 }, { x: 3.24, y: -2.4 }, { x: 3.24, y: 2.4 }, { x: -3.24, y: 2.4 }],
};

export function makeBoard(spec: BoardSpec): Board {
  if (spec.lesson) {
    const pins = LESSONS[spec.lesson];
    return finish(spec, pins, [], [], solve(pins)!);
  }
  const n = Math.max(3, Math.min(10, Math.round(spec.pins)));
  const tries = spec.thorns > 0 ? (n <= 6 ? 60 : n <= 8 ? 30 : 14) : 160;
  let top: Board | null = null;
  for (let i = 0; i < tries * 3; i++) {
    // The later rounds run only while nothing at all was found.
    if (i >= tries && top) break;
    const board = candidate(spec, n, mulberry(mix(spec.seed, n, i)), i >= tries, top ? top.gap : -1);
    if (!board) continue;
    top = board;
    if (board.gap >= spec.minGap) break;
  }
  return top ?? plainest(spec, n);
}

/** A board with a gap over `above`, or null when the pins drawn give none. */
function candidate(spec: BoardSpec, n: number, rng: Rng, easy: boolean, above: number): Board | null {
  const pins = scatter(n, rng);
  if (!pins) return null;
  const set = placeThorns(pins, spec.thorns, rng, easy);
  if (!set) return null;
  const pearls = placePearls(pins, set.thorns, set.best, spec.pearls, rng);
  if (!pearls) return null;
  const board = finish(spec, pins, set.thorns, pearls, set.best);
  if (!Number.isFinite(board.gap) || board.gap <= above) return null;
  if (pearlsPay(pins, set.thorns, pearls, set.best)) return null;
  return replay(board.pins, board.thorns, board.best) ? board : null;
}

/**
 * Could a net through some of the pearl pins be as short as the best one? A pin lets films bend round a thorn,
 * so with thorns it can; without them one more pin never shortens a net.
 */
function pearlsPay(pins: readonly Vec2[], thorns: readonly Thorn[], pearls: readonly Vec2[], best: Solution): boolean {
  if (!thorns.length) return false;
  const most = best.length * (1 + PEARL_COST);
  for (let set = 1; set < 1 << pearls.length; set++) {
    const all = [...pins, ...pearls.filter((_, i) => set & (1 << i))];
    const free = solve(all)!.length;
    if (free >= most) continue;
    const net = solve(all, thorns, most / free);
    if (net && net.length < most) return true;
  }
  return false;
}

/** Last resort: the required pins alone, which can always be solved. With no thorns, no pearl can pay. */
function plainest(spec: BoardSpec, n: number): Board {
  for (let i = 0; ; i++) {
    const pins = scatter(n, mulberry(mix(spec.seed, n, i, 7)));
    if (pins) return finish(spec, pins, [], [], solve(pins)!);
  }
}

function finish(spec: BoardSpec, required: readonly Vec2[], thorns: Thorn[], pearls: readonly Vec2[], best: Solution): Board {
  const pins: Pin[] = [
    ...required.map((p, id): Pin => ({ id, kind: 'pin', x: p.x, y: p.y })),
    ...pearls.map((p, i): Pin => ({ id: required.length + i, kind: 'pearl', x: p.x, y: p.y })),
  ];
  return { spec, pins, thorns, best, gap: Math.max(0, greedyLength(pins, thorns) / best.length - 1) };
}

const between = (rng: Rng, lo: number, hi: number) => lo + (hi - lo) * rng();
const anywhere = (rng: Rng): Vec2 => ({ x: between(rng, -REACH, REACH), y: between(rng, -REACH, REACH) });
const nearest = (p: Vec2, others: readonly Vec2[]) => others.reduce((m, o) => Math.min(m, dist(p, o)), Infinity);

/** Pins one by one, each the loneliest of three tries, so that they spread without looking like a grid. */
function scatter(n: number, rng: Rng): Vec2[] | null {
  const pins: Vec2[] = [];
  for (let miss = 0; pins.length < n; ) {
    const tries = [anywhere(rng), anywhere(rng), anywhere(rng)];
    const p = tries.reduce((a, b) => (nearest(b, pins) > nearest(a, pins) ? b : a));
    if (nearest(p, pins) >= PIN_GAP) pins.push(p);
    else if (++miss > 80) return null;
  }
  const xs = pins.map((p) => p.x);
  const ys = pins.map((p) => p.y);
  const need = n === 3 ? 3.5 : 5;
  if (Math.max(...xs) - Math.min(...xs) < need || Math.max(...ys) - Math.min(...ys) < need) return null;
  return pins;
}

/**
 * About half of the thorns go across the best net so far, which moves it elsewhere; the others stand beside its
 * films, where they block the ways around. All across would often leave a single way to join few pins: no puzzle.
 */
function placeThorns(pins: readonly Vec2[], count: number, rng: Rng, easy: boolean): { thorns: Thorn[]; best: Solution } | null {
  // Longer detours than this are no fun and slow to prove shortest.
  const limit = pins.length <= 6 ? 1.25 : pins.length <= 8 ? 1.12 : 1.07;
  let best = solve(pins);
  const thorns: Thorn[] = [];
  for (let i = 0; i < count; i++) {
    let across = !easy && (i === 0 ? rng() < 0.8 : rng() < 0.4);
    let done = false;
    for (let t = 0; t < 60 && !done && best; t++) {
      const [a, b] = pickFilm(best, rng);
      const at = lerp(a, b, between(rng, 0.2, 0.8));
      const r = between(rng, THORN_R[0], THORN_R[1]);
      const l = dist(a, b) || 1;
      const off = (across ? between(rng, 0, 0.5) * r : r + between(rng, 0.12, 0.7)) * (rng() < 0.5 ? -1 : 1);
      const thorn: Thorn = { x: at.x - ((b.y - a.y) / l) * off, y: at.y + ((b.x - a.x) / l) * off, r };
      if (Math.max(Math.abs(thorn.x), Math.abs(thorn.y)) > REACH) continue;
      if (nearest(thorn, pins) < r + THORN_CLEAR) continue;
      if (thorns.some((o) => dist(o, thorn) < o.r + r + 0.4)) continue;
      if (across) {
        const next = solve(pins, [...thorns, thorn], limit);
        across = false; // one search per thorn: if this one leaves no net, the next tries go beside
        if (!next) continue;
        best = next;
      } else if (best.edges.some(([j, k]) => hitsThorn(best!.nodes[j]!, best!.nodes[k]!, [thorn], GRAZE))) continue;
      // A thorn that leaves the best net alone leaves it the best.
      thorns.push(thorn);
      done = true;
    }
    if (!done) return null;
  }
  // A net that passes a hair's breadth from a thorn would burst on every wobble.
  if (!best || best.edges.some(([j, k]) => hitsThorn(best!.nodes[j]!, best!.nodes[k]!, thorns, GRAZE))) return null;
  return { thorns, best };
}

function pickFilm(s: Solution, rng: Rng): [Vec2, Vec2] {
  let at = rng() * s.length;
  for (const [i, j] of s.edges) {
    at -= dist(s.nodes[i]!, s.nodes[j]!);
    if (at <= 0) return [s.nodes[i]!, s.nodes[j]!];
  }
  const [i, j] = s.edges[0]!;
  return [s.nodes[i]!, s.nodes[j]!];
}

function placePearls(pins: readonly Vec2[], thorns: readonly Thorn[], best: Solution, count: number, rng: Rng): Vec2[] | null {
  const pearls: Vec2[] = [];
  for (let t = 0; t < 600 && pearls.length < count; t++) {
    const p = anywhere(rng);
    const off = best.edges.reduce((m, [i, j]) => Math.min(m, segDist(p, best.nodes[i]!, best.nodes[j]!)), Infinity);
    if (off < PEARL_OFF[0] || off > PEARL_OFF[1]) continue;
    if (nearest(p, pins) < PIN_GAP || nearest(p, pearls) < PIN_GAP) continue;
    if (thorns.some((o) => dist(o, p) < o.r + THORN_CLEAR)) continue;
    pearls.push(p);
  }
  return pearls.length === count ? pearls : null;
}

const pinAnchor = (p: Vec2, pin: number): Anchor => ({ type: 'pin', pin, x: p.x, y: p.y });

/**
 * The net of a player who always joins the two nearest pieces pin to pin, then lets the soap rest. Links that
 * a thorn blocks or bursts are given up for the next ones; Infinity if that never joins all the required pins.
 */
export function greedyLength(pins: readonly Pin[], thorns: readonly Thorn[]): number {
  const own = pins.filter((p) => p.kind === 'pin').map((p, id): Pin => ({ ...p, id }));
  const links: { a: number; b: number; d: number }[] = [];
  for (let a = 0; a < own.length; a++) for (let b = a + 1; b < own.length; b++) links.push({ a, b, d: dist(own[a]!, own[b]!) });
  links.sort((p, q) => p.d - q.d);
  const net = new SoapNet(own, thorns);
  let left = links;
  for (let round = 0; round < 12; round++) {
    const drawn = new Set<(typeof links)[number]>();
    for (const l of left) {
      const a = pinAnchor(own[l.a]!, l.a);
      const b = pinAnchor(own[l.b]!, l.b);
      if (!net.closesRing(a, b) && net.draw(a, b).ok) drawn.add(l);
    }
    net.settle();
    if (net.connected) return net.length;
    if (!drawn.size) break;
    left = left.filter((l) => !drawn.has(l));
  }
  return Infinity;
}

/**
 * Plays a known net: draws it pin by pin on fresh soap, using only what a player can do. The soap comes to rest after
 * every film: drawn all at once, films would stand still where a player's slide into a thorn and burst.
 * Returns the soap, or null if no order of drawing tried ends in that net. `wait` is how the soap comes to rest.
 */
export function replay(
  pins: readonly Pin[], thorns: readonly Thorn[], goal: Solution, wait: (net: SoapNet) => void = (net) => void net.settle(),
): SoapNet | null {
  const n = goal.nodes.length - goal.junctions;
  for (let start = 0; start < n; start++) {
    const net = new SoapNet(pins, thorns);
    if (!redraw(net, goal, n, start, thorns, wait)) continue;
    if (net.connected && Math.abs(net.length / goal.length - 1) <= REPLAY_SLACK) return net;
  }
  return null;
}

function redraw(net: SoapNet, goal: Solution, n: number, start: number, thorns: readonly Thorn[], wait: (net: SoapNet) => void): boolean {
  const near: number[][] = goal.nodes.map(() => []);
  for (const [a, b] of goal.edges) {
    near[a]!.push(b);
    near[b]!.push(a);
  }
  const inside = new Set([start]);
  for (let joined = 1; joined < n; joined++) {
    // Ways from the drawn part to a new pin through junctions only, fewest first.
    const ways: number[][] = [];
    const queue = [...inside].map((q) => [q]);
    for (let way = queue.shift(); way; way = queue.shift()) {
      const end = way[way.length - 1]!;
      if (way.length > 1 && end < n) {
        ways.push(way);
        continue;
      }
      for (const o of near[end]!) if (!inside.has(o) && !way.includes(o)) queue.push([...way, o]);
    }
    const drawn = ways.find((way) => {
      const to = way[way.length - 1]!;
      const target = pinAnchor(goal.nodes[to]!, to);
      const from = way[0]!;
      const at = goal.nodes[from]!;
      if (from < n) return net.draw(pinAnchor(at, from), target).ok;
      // A junction of the goal lies on some film already drawn: the nearest one stands for it.
      let film: Anchor | null = null;
      let best = Infinity;
      const nodes = new Map(net.snapshot.nodes.map((q) => [q.id, q]));
      for (const f of net.snapshot.films) {
        const a = nodes.get(f.a)!;
        const b = nodes.get(f.b)!;
        const t = Math.max(0.12, Math.min(0.88, nearestT(at, a, b)));
        const p = lerp(a, b, t);
        const d = dist(p, at);
        if (d < best && !hitsThorn(p, goal.nodes[to]!, thorns)) {
          best = d;
          film = { type: 'film', film: f.id, t, ...p };
        }
      }
      return film !== null && net.draw(film, target).ok;
    });
    if (!drawn) return false;
    drawn.forEach((q) => inside.add(q));
    wait(net);
  }
  return true;
}
