// All the computing of the proof page, away from the page itself so that it never stutters.

import type { Anchor, Pin, Vec2 } from '../contracts';
import { greedyLength } from '../core/board';
import { SoapNet } from '../core/net';
import { mix, mulberry } from '../core/rng';
import { solve } from '../core/steiner';
import { relaxed, scatter, topologies } from './brute';
import { CASES } from './cases';
import { BRUTE, COUNTS, ROUND, type Reply, type Tally } from './protocol';

const LOT = 10;
/** A net counts as the best one within this share. */
const SAME = 1e-4;

const post = (r: Reply) => (self as unknown as Worker).postMessage(r);

function published(): void {
  CASES.forEach((c, index) => post({ type: 'case', index, net: solve(c.pins) }));
}

function bruteForce(): void {
  BRUTE.forEach(([n, boards], row) => {
    let tried = 0;
    let worst = 0;
    for (let b = 0; b < boards; b++) {
      const pins = scatter(n, mix(11, n, b));
      let best = Infinity;
      for (const t of topologies(n)) {
        tried++;
        best = Math.min(best, relaxed(pins, t).length);
      }
      const found = solve(pins)?.length ?? Infinity;
      worst = Math.max(worst, Math.abs(found / best - 1));
      post({ type: 'brute', row, boards: b + 1, tried, worst });
    }
  });
}

/** Draws between two random pins in separate pieces and lets the soap rest, until all is one piece. */
function randomLength(own: readonly Pin[], seed: number): number {
  const rng = mulberry(seed);
  const net = new SoapNet(own, []);
  const any = (): Anchor => {
    const p = own[Math.floor(rng() * own.length)]!;
    return { type: 'pin', pin: p.id, x: p.x, y: p.y };
  };
  for (let i = 0; i < 1000 && !net.connected; i++) {
    const a = any();
    const b = any();
    if (net.closesRing(a, b) || !net.draw(a, b).ok) continue;
    net.settle();
  }
  return net.connected ? net.length : Infinity;
}

const add = (t: Tally, length: number, best: number) => {
  const over = Math.max(0, length / best - 1);
  if (over <= SAME) t.best++;
  else t.excess += over;
};

function experiment(from: number): void {
  for (let lot = 0; lot < ROUND; lot += LOT) {
    for (const n of COUNTS) {
      const near: Tally = { best: 0, excess: 0 };
      const random: Tally = { best: 0, excess: 0 };
      let boards = 0;
      for (let i = 0; i < LOT; i++) {
        const seed = mix(29, n, from + lot + i);
        const pins = scatter(n, seed).map((p: Vec2, id): Pin => ({ id, kind: 'pin', ...p }));
        const best = solve(pins)!.length;
        const lengths = [greedyLength(pins, []), randomLength(pins, mix(seed, 1))] as const;
        if (!lengths.every(Number.isFinite)) continue; // a player who never joined them all has no net to compare
        boards++;
        add(near, lengths[0], best);
        add(random, lengths[1], best);
      }
      post({ type: 'lot', pins: n, boards, near, random });
    }
  }
  post({ type: 'end', of: 'round' });
}

/** The page asks for a round of the experiment, numbered from 0; the first one comes after the proofs. */
self.addEventListener('message', (e: MessageEvent<number>) => {
  if (e.data === 0) {
    published();
    bruteForce();
    post({ type: 'end', of: 'proof' });
  }
  experiment(e.data * ROUND);
});
