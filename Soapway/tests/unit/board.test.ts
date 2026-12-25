import { describe, expect, it } from 'vitest';
import type { BoardSpec, Vec2 } from '../../src/contracts';
import { greedyLength, makeBoard, replay } from '../../src/core/board';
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
