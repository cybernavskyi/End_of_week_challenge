import { describe, expect, it } from 'vitest';
import { scissorOrder, showLength } from '../../../src/app/perform';
import { SOLID_IDS } from '../../../src/contracts';
import { canCut, classicCuts, getSolid, isNet, randomCuts, seededRng } from '../../../src/core';

describe('the order of the scissors', () => {
  it('makes every cut of a net once, each one allowed when its turn comes, and ends on a net', () => {
    const rng = seededRng(5);
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      for (const cuts of [classicCuts(solid), randomCuts(solid, rng), randomCuts(solid, rng)]) {
        const order = scissorOrder(solid, cuts);
        expect([...order].sort((a, b) => a - b)).toEqual([...cuts].sort((a, b) => a - b));
        const made = new Set<number>();
        for (const e of order) {
          expect(canCut(solid, made, e)).toBe(true);
          made.add(e);
        }
        expect(isNet(solid, made)).toBe(true);
      }
    }
  });

  it('walks: each cut after the first touches a corner an earlier cut reached', () => {
    const solid = getSolid('truncated-icosahedron');
    const order = scissorOrder(solid, classicCuts(solid));
    const reached = new Set<number>();
    order.forEach((e, i) => {
      const edge = solid.edges[e]!;
      if (i > 0) expect(reached.has(edge.a) || reached.has(edge.b)).toBe(true);
      reached.add(edge.a);
      reached.add(edge.b);
    });
  });

  it('is the same every time, and copes with no cuts, loose cuts and ids that are no edge', () => {
    const cube = getSolid('cube');
    const cuts = classicCuts(cube);
    expect(scissorOrder(cube, cuts)).toEqual(scissorOrder(cube, new Set([...cuts].reverse())));
    expect(scissorOrder(cube, new Set())).toEqual([]);
    // two cuts that share no corner are both made
    const a = cube.edges[0]!;
    const far = cube.edges.find((e) => e.a !== a.a && e.a !== a.b && e.b !== a.a && e.b !== a.b)!;
    expect(scissorOrder(cube, new Set([a.id, far.id])).sort((x, y) => x - y)).toEqual([a.id, far.id].sort((x, y) => x - y));
    expect(scissorOrder(cube, new Set([0, 99]))).toEqual([0]);
  });

  it('takes under a second however many cuts there are', () => {
    expect(showLength(3)).toBe(210);
    expect(showLength(7)).toBe(490);
    expect(showLength(59)).toBe(900);
  });
});
