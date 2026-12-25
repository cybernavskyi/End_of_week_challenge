import { describe, expect, it } from 'vitest';
import type { Board, BoardSpec, Vec2 } from '../../src/contracts';
import { greedyLength, makeBoard, replay } from '../../src/core/board';
import type { SoapNet } from '../../src/core/net';
import { hitsThorn, segDist } from '../../src/core/geom';
import { solve } from '../../src/core/steiner';

const spec = (o: Partial<BoardSpec>): BoardSpec => ({ seed: 1, kind: 'plain', pins: 5, thorns: 0, pearls: 0, minGap: 0.02, ...o });
const gapOf = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const SPECS: BoardSpec[] = [];
for (let seed = 1; seed <= 4; seed++) {
  for (const pins of [3, 4, 5, 6, 7, 8, 9]) SPECS.push(spec({ seed, pins }));
  SPECS.push(spec({ seed, kind: 'thorns', pins: 4, thorns: 2 }), spec({ seed, kind: 'thorns', pins: 6, thorns: 3 }));
  SPECS.push(spec({ seed, kind: 'thorns', pins: 8, thorns: 4 }), spec({ seed, kind: 'pearls', pins: 5, pearls: 2 }));
  SPECS.push(spec({ seed, kind: 'pearls', pins: 8, pearls: 3 }), spec({ seed, kind: 'boss', pins: 9, thorns: 3, pearls: 1 }));
}
const BOARDS = SPECS.map(makeBoard);

describe('makeBoard', () => {
  it('gives what the spec asks for', () => {
    for (const b of BOARDS) {
      expect(b.pins.map((p) => p.id)).toEqual(b.pins.map((_, i) => i));
      expect(b.pins.filter((p) => p.kind === 'pin').length).toBe(b.spec.pins);
      expect(b.pins.slice(b.spec.pins).map((p) => p.kind)).toEqual(Array(b.spec.pearls).fill('pearl'));
      expect(b.thorns.length).toBe(b.spec.thorns);
      expect(Number.isFinite(b.gap) && b.gap >= 0).toBe(true);
    }
  });

  it('keeps its distances', () => {
    for (const { pins, thorns, best } of BOARDS) {
      for (const p of pins) {
        expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThanOrEqual(4.4);
        for (const q of pins) if (q.id > p.id) expect(gapOf(p, q)).toBeGreaterThanOrEqual(1.3);
        for (const t of thorns) expect(gapOf(p, t)).toBeGreaterThanOrEqual(t.r + 0.45);
        if (p.kind === 'pearl') {
          const off = Math.min(...best.edges.map(([a, b]) => segDist(p, best.nodes[a]!, best.nodes[b]!)));
          expect(off).toBeGreaterThanOrEqual(1);
          expect(off).toBeLessThanOrEqual(2.2);
        }
      }
      for (const t of thorns) {
        expect(t.r).toBeGreaterThanOrEqual(0.35);
        expect(t.r).toBeLessThanOrEqual(0.6);
      }
    }
  });

  it('carries the exact best net, clear of the thorns', () => {
    for (const b of BOARDS) {
      const pins = b.pins.filter((p) => p.kind === 'pin');
      expect(b.best.edges.some(([i, j]) => hitsThorn(b.best.nodes[i]!, b.best.nodes[j]!, b.thorns))).toBe(false);
      expect(Math.abs(b.best.length / solve(pins, b.thorns)!.length - 1)).toBeLessThan(3e-6);
      expect(b.gap).toBeCloseTo(Math.max(0, greedyLength(b.pins, b.thorns) / b.best.length - 1), 9);
    }
  });

  it('puts thorns where they matter on most thorn boards', () => {
    const thorny = BOARDS.filter((b) => b.thorns.length);
    const moved = thorny.filter((b) => b.best.length > solve(b.pins.filter((p) => p.kind === 'pin'))!.length * 1.0001);
    expect(moved.length).toBeGreaterThan(thorny.length / 2);
  });

  it('can be played to the best net, by drawing alone', () => {
    for (const b of BOARDS) {
      const net = replay(b.pins, b.thorns, b.best);
      expect(net, JSON.stringify(b.spec)).not.toBeNull();
      expect(net!.connected && net!.settled).toBe(true);
      expect(Math.abs(net!.length / b.best.length - 1)).toBeLessThan(5e-4);
      // and nothing on offer rests below it
      expect(net!.length).toBeGreaterThan(b.best.length * (1 - 2e-6));
    }
  });

  it('can be played to the best net while the soap moves, frame by frame, past the thorns', () => {
    // As on the screen: a film, then up to five seconds of soap sliding wherever it wants, thorns included.
    const live = (net: SoapNet): void => {
      for (let i = 0; i < 300 && !net.settled; i++) net.step(1 / 60);
    };
    for (const b of BOARDS.filter((x) => x.thorns.length)) expect(replay(b.pins, b.thorns, b.best, live), JSON.stringify(b.spec)).not.toBeNull();
  });

  it('gives the same board for the same spec, and another for another seed', () => {
    for (const i of [2, 7, 12]) {
      expect(makeBoard(SPECS[i]!)).toEqual(BOARDS[i]);
      expect(makeBoard({ ...SPECS[i]!, seed: 77 }).pins).not.toEqual(BOARDS[i]!.pins);
    }
  });

  it('meets an ordinary gap on most boards', () => {
    const asked = BOARDS.filter((b) => b.spec.pins > 3);
    expect(asked.filter((b) => b.gap >= b.spec.minGap).length / asked.length).toBeGreaterThan(0.8);
  });

  it('still returns a board when the wish is out of reach', () => {
    const b = makeBoard(spec({ kind: 'thorns', pins: 3, thorns: 4, minGap: 0.5 }));
    expect(b.pins.length).toBe(3);
    expect(b.best.length).toBeGreaterThan(0);
  });
});

describe('pearl pins among thorns', () => {
  /** Shortest net over the required pins and at least one pearl pin, as a share of the best; null if none within 2%. */
  const throughPearls = (b: Board): number | null => {
    const own = b.pins.filter((p) => p.kind === 'pin');
    const pearls = b.pins.filter((p) => p.kind === 'pearl');
    let least: number | null = null;
    for (let set = 1; set < 1 << pearls.length; set++) {
      const all = [...own, ...pearls.filter((_, i) => set & (1 << i))];
      const s = solve(all, b.thorns, Math.max(1, (b.best.length * 1.02) / solve(all)!.length));
      if (s) least = Math.min(least ?? Infinity, s.length / b.best.length);
    }
    return least;
  };

  it('never make a net shorter than the best one', () => {
    const asked = [[5, 2, 1], [7, 2, 1], [9, 3, 1], [6, 2, 2]] as const;
    let near = 0;
    for (const [pins, thorns, pearls] of asked) for (let seed = 1; seed <= 12; seed++) {
      const b = makeBoard(spec({ seed: seed * 101, kind: 'boss', pins, thorns, pearls, minGap: 0.04 }));
      expect(b.pins.length).toBe(pins + pearls);
      expect(b.thorns.length).toBe(thorns);
      const share = throughPearls(b);
      if (share === null) continue;
      near++;
      expect(share, JSON.stringify(b.spec)).toBeGreaterThanOrEqual(1.004);
    }
    // the check above looked at something
    expect(near).toBeGreaterThan(0);
  });

  it('are left out with the thorns when no such board can be made', () => {
    const b = makeBoard(spec({ kind: 'boss', pins: 3, thorns: 30, pearls: 1 }));
    expect(b.thorns).toEqual([]);
    expect(b.pins.every((p) => p.kind === 'pin')).toBe(true);
    expect(b.best.length).toBeCloseTo(solve(b.pins)!.length, 9);
  });
});

describe('lessons', () => {
  it.each([['three', 3, 1], ['four', 4, 2], ['oblong', 4, 2]] as const)('%s', (lesson, pins, junctions) => {
    const b = makeBoard(spec({ lesson, pins }));
    expect(b.pins.length).toBe(pins);
    expect(b.best.junctions).toBe(junctions);
    expect(replay(b.pins, b.thorns, b.best)).not.toBeNull();
    if (lesson === 'four') expect(gapOf(b.pins[0]!, b.pins[1]!)).toBeCloseTo(gapOf(b.pins[1]!, b.pins[2]!), 9);
    if (lesson === 'oblong') expect(gapOf(b.pins[0]!, b.pins[1]!) / gapOf(b.pins[1]!, b.pins[2]!)).toBeCloseTo(1.35, 2);
  });
});
