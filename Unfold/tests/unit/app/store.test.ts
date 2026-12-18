import { describe, expect, it } from 'vitest';
import { createStore } from '../../../src/app/store';
import { type AppState } from '../../../src/contracts';
import { canCut, classicCuts, getSolid, seededRng } from '../../../src/core';

const fresh = (): AppState => ({ solidId: 'cube', cuts: new Set(), fold: 0, paper: 'letter', style: 'plain' });
const make = () => createStore(fresh(), seededRng(1));

/** Tap allowed edges in rising order until the solid opens; returns the taps that cut. */
function openByHand(store: ReturnType<typeof make>): number[] {
  const solid = store.derived().solid;
  const made: number[] = [];
  for (const edge of solid.edges) {
    if (store.derived().tree !== null) break;
    if (canCut(solid, store.get().cuts, edge.id)) {
      expect(store.tapEdge(edge.id)).toBe('cut');
      made.push(edge.id);
    }
  }
  return made;
}

describe('the store', () => {
  it('starts on a closed cube that needs seven cuts', () => {
    const store = make();
    expect(store.get().cuts.size).toBe(0);
    expect(store.derived().needed).toBe(7);
    expect(store.derived().tree).toBeNull();
    expect(store.derived().overlapping.size).toBe(0);
  });

  it('cuts a joined edge and rejoins a cut one', () => {
    const store = make();
    expect(store.tapEdge(3)).toBe('cut');
    expect([...store.get().cuts]).toEqual([3]);
    expect(store.get().fold).toBe(0);
    expect(store.tapEdge(3)).toBe('rejoined');
    expect(store.get().cuts.size).toBe(0);
  });

  it('opens at the seventh allowed cut, refuses a fold of the net, and closes when an edge is rejoined', () => {
    const store = make();
    const made = openByHand(store);
    expect(made.length).toBe(7);
    expect(store.derived().tree).not.toBeNull();
    expect(store.get().fold).toBe(1);

    const before = store.get();
    const joined = store.derived().solid.edges.find((e) => !before.cuts.has(e.id))!;
    expect(store.tapEdge(joined.id)).toBe('refused');
    expect(store.get()).toBe(before);

    expect(store.tapEdge(made[0]!)).toBe('rejoined');
    expect(store.derived().tree).toBeNull();
    expect(store.get().fold).toBe(0);
  });

  it('refuses an edge that is not an edge', () => {
    const store = make();
    expect(store.tapEdge(99)).toBe('refused');
    expect(store.tapEdge(-1)).toBe('refused');
    expect(store.tapEdge(0.5)).toBe('refused');
    expect(store.get().cuts.size).toBe(0);
  });

  it('Classic and Shuffle give an open net with no overlap; Rejoin all closes it', () => {
    const store = make();
    store.classic();
    expect([...store.get().cuts].sort((a, b) => a - b)).toEqual([...classicCuts(getSolid('cube'))].sort((a, b) => a - b));
    expect(store.derived().tree).not.toBeNull();
    expect(store.get().fold).toBe(1);
    store.shuffle();
    expect(store.derived().tree).not.toBeNull();
    expect(store.derived().overlapping.size).toBe(0);
    store.reset();
    expect(store.get().cuts.size).toBe(0);
    expect(store.get().fold).toBe(0);
  });

  it('folds only an open net, and keeps the fold between 0 and 1', () => {
    const store = make();
    store.setFold(0.5);
    expect(store.get().fold).toBe(0);
    store.classic();
    store.setFold(0.25);
    expect(store.get().fold).toBe(0.25);
    store.setFold(7);
    expect(store.get().fold).toBe(1);
    store.setFold(-2);
    expect(store.get().fold).toBe(0);
    // still a net: the slider at closed does not undo the cuts
    expect(store.derived().tree).not.toBeNull();
  });

  it('a new solid starts closed; the same solid again changes nothing', () => {
    const store = make();
    store.classic();
    let calls = 0;
    store.subscribe(() => calls++);
    store.setSolid('cube');
    expect(calls).toBe(0);
    expect(store.get().cuts.size).toBe(7);
    store.setSolid('icosahedron');
    expect(calls).toBe(1);
    expect(store.get().solidId).toBe('icosahedron');
    expect(store.get().cuts.size).toBe(0);
    expect(store.derived().needed).toBe(11);
  });

  it('load takes a copy of the cuts, and listeners can leave', () => {
    const store = make();
    const cuts = new Set([0, 1]);
    let calls = 0;
    const leave = store.subscribe(() => calls++);
    store.load('cube', cuts);
    cuts.add(5);
    expect(store.get().cuts.size).toBe(2);
    expect(calls).toBe(1);
    leave();
    store.setPaper('a4');
    store.setStyle('neon');
    expect(calls).toBe(1);
    expect(store.get().paper).toBe('a4');
    expect(store.get().style).toBe('neon');
  });

  it('does the work of a state once: derived is the same object until the cuts change', () => {
    const store = make();
    store.classic();
    const first = store.derived();
    store.setFold(0.4);
    store.setPaper('a4');
    expect(store.derived()).toBe(first);
    store.reset();
    expect(store.derived()).not.toBe(first);
  });
});
