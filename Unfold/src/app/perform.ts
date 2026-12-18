// A ready-made net is not dropped on the solid all at once: its cuts are made one after another,
// in the order a pair of scissors would make them, and the solid opens at the last one
// (plans/T09-scissors.md). With reduced motion the cuts are made at once.
import { type Cuts, type Solid, type SolidId } from '../contracts';
import { getSolid } from '../core';
import { type Store } from './store';

/**
 * The cuts in the order scissors would make them: the cuts of a net form a tree over the corners,
 * and this is a walk along that tree from one of its ends. Cuts that the walk does not reach
 * (when the cuts are not one tree) follow in rising order.
 */
export function scissorOrder(solid: Solid, cuts: Cuts): number[] {
  const at = new Map<number, number[]>();
  const sorted = [...cuts].filter((e) => solid.edges[e] !== undefined).sort((a, b) => a - b);
  for (const e of sorted) {
    const edge = solid.edges[e]!;
    for (const v of [edge.a, edge.b]) {
      const list = at.get(v);
      if (list) list.push(e);
      else at.set(v, [e]);
    }
  }
  // an end of the tree: a corner that only one cut reaches
  let start = -1;
  for (const [v, list] of [...at].sort((a, b) => a[0] - b[0])) {
    if (list.length === 1) {
      start = v;
      break;
    }
    if (start < 0) start = v;
  }
  const order: number[] = [];
  const done = new Set<number>();
  const walk = (v: number): void => {
    for (const e of at.get(v) ?? []) {
      if (done.has(e)) continue;
      done.add(e);
      order.push(e);
      const edge = solid.edges[e]!;
      walk(edge.a === v ? edge.b : edge.a);
    }
  };
  if (start >= 0) walk(start);
  for (const e of sorted) if (!done.has(e)) order.push(e);
  return order;
}

/** How long the whole cutting takes, in milliseconds, for a number of cuts. */
export function showLength(cuts: number): number {
  return Math.min(900, 70 * cuts);
}

export interface Performer {
  /** Cut the solid this way, one cut after another. Anything already playing is dropped. */
  play(solidId: SolidId, cuts: Cuts): void;
  /** True while cuts are still to come. */
  busy(): boolean;
  cancel(): void;
}

/** `instant` is asked at each play: true means make the cuts at once (reduced motion). */
export function createPerformer(store: Store, instant: () => boolean): Performer {
  let timer = 0;
  /** The cuts this performer last set; anything else in the store means someone else acted. */
  let expected: Cuts | null = null;

  const stop = (): void => {
    window.clearTimeout(timer);
    timer = 0;
    expected = null;
  };

  return {
    busy: () => expected !== null,
    cancel: stop,
    play(solidId, cuts) {
      stop();
      const order = scissorOrder(getSolid(solidId), cuts);
      if (instant() || order.length === 0) {
        store.load(solidId, cuts);
        return;
      }
      const gap = showLength(order.length) / order.length;
      let made = new Set<number>();
      store.load(solidId, made);
      expected = store.get().cuts;
      let next = 0;
      let started = 0;
      const step = (): void => {
        // a tap, a key or another button changed the cuts: they are the visitor's now
        if (store.get().cuts !== expected || store.get().solidId !== solidId) {
          stop();
          return;
        }
        if (started === 0) started = performance.now();
        // as many cuts as the clock says are due, so a slow frame does not stretch the show
        const due = Math.min(order.length, Math.floor((performance.now() - started) / gap) + 1);
        if (due > next) {
          made = new Set(made);
          while (next < due) made.add(order[next++]!);
          store.load(solidId, made);
          expected = store.get().cuts;
        }
        if (next >= order.length) {
          stop();
          return;
        }
        timer = window.setTimeout(step, gap);
      };
      // a beat first, so a solid that was open is seen to start closing
      timer = window.setTimeout(step, 140);
    },
  };
}
