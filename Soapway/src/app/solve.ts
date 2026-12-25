// Draws a known best net by playing: whole films first, then side films onto them, so that the soap relaxes into it.
// Used by window.__soapway.solveNow() for tests.
import { type Anchor, type Board, type SoapNetApi } from '../contracts';
import { SoapNet } from '../core/net';

/** [pin, other pin] or [pin, film between two earlier nodes at t] */
type Step = { pin: number; to: number } | { pin: number; between: [string, string]; t: number; made: string };

const near = (net: SoapNetApi, board: Board): boolean => net.connected && net.length <= board.best.length * 1.0025;

function plan(board: Board, order: (a: number[]) => number[], even: boolean, spread: () => number): Step[] {
  const { nodes, edges } = board.best;
  // The pins of the solution are the required pins in order; find them on the board.
  const required = board.pins.filter((p) => p.kind === 'pin').map((p) => p.id);
  const links = nodes.map((): number[] => []);
  for (const [a, b] of edges) {
    links[a]!.push(b);
    links[b]!.push(a);
  }
  const steps: Step[] = [];
  const isPin = (n: number): boolean => n < required.length;
  const key = (n: number): string => (isPin(n) ? `p${required[n]!}` : `j${n}`);

  /** from node `start`, away from `back`, along junctions to the first pin */
  const walk = (start: number, back: number): number[] => {
    const path = [start];
    let prev = back;
    let here = start;
    while (!isPin(here)) {
      const on = order(links[here]!.filter((n) => n !== prev))[0]!;
      prev = here;
      here = on;
      path.push(here);
    }
    return path;
  };
  const lengthAlong = (path: number[]): number[] => {
    const at = [0];
    for (let i = 1; i < path.length; i++) {
      const a = nodes[path[i - 1]!]!;
      const b = nodes[path[i]!]!;
      at.push(at[i - 1]! + spread() * (even ? 1 : Math.max(0.05, Math.hypot(a.x - b.x, a.y - b.y))));
    }
    return at;
  };
  /** a film was drawn from key(path[0]) to the last pin; put the junctions between on it, in order */
  const dress = (path: number[]): void => {
    const at = lengthAlong(path);
    const end = path.length - 1;
    for (let i = 1; i < end; i++) {
      const j = path[i]!;
      const side = links[j]!.find((n) => n !== path[i - 1] && n !== path[i + 1])!;
      const branch = [j, ...walk(side, j)];
      const pin = branch[branch.length - 1]!;
      steps.push({
        pin: required[pin]!,
        between: [key(path[i - 1]!), key(path[end]!)],
        t: (at[i]! - at[i - 1]!) / (at[end]! - at[i - 1]!),
        made: key(j),
      });
      dress(branch);
    }
  };

  const seen = new Set<string>();
  for (const start of order(required.map((_, i) => i))) {
    for (const on of order(links[start]!)) {
      const path = [start, ...walk(on, start)];
      const inner = path.slice(1, -1);
      const mark = isPin(on) ? [start, on].sort((a, b) => a - b).join('-') : `j${inner[0]!}`;
      if (seen.has(mark)) continue;
      seen.add(mark);
      // every junction of this full component is covered by this one path
      const queue = [...inner];
      while (queue.length) {
        const j = queue.pop()!;
        seen.add(`j${j}`);
        for (const n of links[j]!) if (!isPin(n) && !seen.has(`j${n}`)) queue.push(n);
      }
      steps.push({ pin: required[start]!, to: required[path[path.length - 1]!]! });
      dress(path);
    }
  }
  return steps;
}

function perform(net: SoapNetApi, board: Board, steps: readonly Step[], rest: boolean): boolean {
  net.clear();
  const ids = new Map<string, number>();
  for (const n of net.snapshot.nodes) if (n.pin >= 0) ids.set(`p${n.pin}`, n.id);
  const pinAnchor = (pin: number): Anchor => ({ type: 'pin', pin, x: board.pins[pin]!.x, y: board.pins[pin]!.y });
  for (const s of steps) {
    let to: Anchor;
    if ('to' in s) to = pinAnchor(s.to);
    else {
      const [a, b] = [ids.get(s.between[0]), ids.get(s.between[1])];
      const film = net.snapshot.films.find((f) => (f.a === a && f.b === b) || (f.a === b && f.b === a));
      if (!film) return false;
      const ends = [film.a, film.b].map((id) => net.snapshot.nodes.find((n) => n.id === id)!);
      const t = film.a === a ? s.t : 1 - s.t;
      to = { type: 'film', film: film.id, t, x: ends[0]!.x + (ends[1]!.x - ends[0]!.x) * t, y: ends[0]!.y + (ends[1]!.y - ends[0]!.y) * t };
    }
    const made = net.draw(pinAnchor(s.pin), to);
    if (!made.ok || made.ring) return false;
    if ('made' in s) {
      const film = net.snapshot.films.find((f) => f.id === made.film);
      const pin = ids.get(`p${s.pin}`);
      if (!film) return false;
      ids.set(s.made, film.a === pin ? film.b : film.a);
    }
    if (rest) net.settle();
  }
  net.settle();
  return near(net, board);
}

/** Leaves `net` at rest in the best net; false if no order of drawing got there. */
export function drawBest(net: SoapNetApi, board: Board): boolean {
  const trial = new SoapNet(board.pins, board.thorns);
  let state = 7;
  const random = (): number => (state = (state * 48271) % 2147483647) / 2147483647;
  const shuffle = (list: number[]): number[] => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  for (let i = 0; i < 3000; i++) {
    const steps = plan(board, i === 0 ? (a) => a : shuffle, i % 3 === 1, i < 200 ? () => 1 : () => 0.1 + random() * 2);
    const rest = i % 4 === 3;
    if (perform(trial, board, steps, rest)) return perform(net, board, steps, rest);
  }
  return false;
}
