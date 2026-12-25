import { describe, expect, it } from 'vitest';
import type { CharmId, Door, DoorKind, Meta, RunState } from '../../src/contracts';
import { bankRun, newMeta } from '../../src/core/meta';
import {
  BOARDS_PER_RUN, buy, canPop, chargePop, chooseDoor, finishBoard, gradeOf, leave, MAX_DEPTH, newRun, next, popPrice, takeCharm, water,
} from '../../src/core/run';
import * as T from '../../src/core/tuning';

/** Freezes all the way down, so any change to an argument throws (modules are strict). */
function frozen<X>(x: X): X {
  if (typeof x === 'object' && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    Object.values(x).forEach(frozen);
  }
  return x;
}

const veteran = (more: Partial<Meta> = {}): Meta => frozen({ ...newMeta(), runs: 5, bestStep: 12, ...more });
const start = (more: Partial<RunState> = {}, meta = veteran(), seed = 7): RunState => frozen({ ...newRun(meta, seed, 0), ...more });
const withCharms = (charms: CharmId[], more: Partial<RunState> = {}): RunState => start({ charms, ...more });
const finish = (run: RunState, waste = 0.5, pearlsJoined = 0, best = 20): RunState =>
  frozen(finishBoard(run, { length: best + waste, best, pearlsJoined }));
const boardAs = (kind: DoorKind, more: Partial<RunState> = {}): RunState => {
  const run = start(more);
  return frozen({ ...run, door: { kind, spec: { ...run.door!.spec!, kind: kind as 'plain' } } });
};
const doorsAt = (step: number, more: Partial<RunState> = {}, meta = veteran(), seed = 7): RunState =>
  frozen(next(start({ step, phase: 'result', tank: 4, ...more }, meta, seed)));
const at = (kind: 'shop' | 'spring', more: Partial<RunState> = {}): RunState =>
  frozen(chooseDoor(start({ phase: 'doors', doors: [{ kind, spec: null }], step: 1, tank: 3, pearls: 50, ...more }), 0));

/** Plays on with a policy for doors until the run ends; returns every state. */
function playThrough(meta: Meta, seed: number, pick: (doors: Door[]) => number, waste = 0): RunState[] {
  const states: RunState[] = [frozen(newRun(meta, seed, 0))];
  for (let i = 0; i < 200; i++) {
    const run = states[states.length - 1]!;
    if (run.phase === 'won' || run.phase === 'lost') return states;
    const after =
      run.phase === 'charm' ? takeCharm(run, 0)
      : run.phase === 'board' ? finish(chargePop(run), waste)
      : run.phase === 'result' ? next(run)
      : run.phase === 'doors' ? chooseDoor(run, pick(run.doors))
      : run.phase === 'shop' ? leave(buy(run, 0))
      : leave(run);
    expect(after).not.toBe(run);
    states.push(frozen(after));
  }
  throw new Error('the run never ended');
}

describe('the start', () => {
  it('begins with three lessons on the first run ever, then the boss', () => {
    let run = frozen(newRun(frozen(newMeta()), 1, 0));
    for (const lesson of ['three', 'four', 'oblong']) {
      expect(run.phase).toBe('board');
      expect(run.door!.kind).toBe('plain');
      expect(run.door!.spec).toMatchObject({ lesson, kind: 'plain', thorns: 0, pearls: 0 });
      run = frozen(next(finish(run, 0.1)));
    }
    expect(run.phase).toBe('doors');
    expect(run.doors.map((d) => d.kind)).toEqual(['boss']);
  });

  it('deals the lessons again until the third board was once finished', () => {
    const lessonFor = (bestStep: number): string | undefined => newRun({ ...newMeta(), runs: 4, bestStep }, 9, 0).door!.spec!.lesson;
    expect(lessonFor(0)).toBe('three');
    expect(lessonFor(2)).toBe('three');
    expect(lessonFor(3)).toBeUndefined();
  });

  it('has no lessons later', () => {
    const run = start();
    expect(run.phase).toBe('board');
    expect(run.door!.spec!.lesson).toBeUndefined();
    expect(next(finish(run)).phase).toBe('doors');
  });

  it('applies the workshop upgrades', () => {
    const plain = start();
    const run = start({}, veteran({ upgrades: { tank: 2, pops: 1, head: 0, door: 1, purse: 2 } }));
    expect(run.tank).toBeCloseTo(plain.tank + 3);
    expect(run.tankMax).toBeCloseTo(plain.tankMax + 3);
    expect(run.freePops).toBe(1);
    expect(run.doorCount).toBe(3);
    expect(run.pearls).toBe(4);
    expect(run.earned).toBe(0);
  });

  it('offers a charm first with the head start, which can be refused', () => {
    const run = start({}, veteran({ upgrades: { tank: 0, pops: 0, head: 1, door: 0, purse: 0 } }));
    expect(run.phase).toBe('charm');
    expect(run.offer).toHaveLength(3);
    const taken = takeCharm(run, 1);
    expect(taken.phase).toBe('board');
    expect(taken.charms).toEqual([run.offer[1]]);
    expect(taken.door).toEqual(run.door);
    expect(takeCharm(run, null)).toMatchObject({ phase: 'board', charms: [] });
    expect(takeCharm(run, 9)).toBe(run);
  });

  it('clamps the depth', () => {
    expect(newRun(veteran(), 1, 99).depth).toBe(MAX_DEPTH);
    expect(newRun(veteran(), 1, -2).depth).toBe(0);
    expect(newRun(veteran(), 1, NaN).depth).toBe(0);
  });
});

describe('bursts', () => {
  it('cost soap and are counted', () => {
    const run = start({ tank: 1 });
    expect(popPrice(run)).toBe(0.25);
    const after = chargePop(run);
    expect(after.tank).toBeCloseTo(0.75);
    expect(after.pops).toBe(1);
  });

  it('are refused when the tank cannot pay, or would be empty', () => {
    for (const tank of [0.1, 0.25]) {
      const run = start({ tank });
      expect(canPop(run)).toBe(false);
      expect(chargePop(run)).toBe(run);
    }
    expect(canPop(start({ tank: 0.26 }))).toBe(true);
    expect(canPop(start({ tank: 0.01, freePops: 1 }))).toBe(true);
    expect(canPop(start({ phase: 'result' }))).toBe(false);
  });

  it('start again from the free ones on the next board', () => {
    let run = start({ freePops: 1 });
    expect(popPrice(run)).toBe(0);
    run = frozen(chargePop(run));
    expect(popPrice(run)).toBe(0.25);
    const doors = frozen(next(finish(run)));
    const again = chooseDoor(doors, doors.doors.findIndex((d) => d.spec));
    expect(again.pops).toBe(0);
    expect(popPrice(again)).toBe(0);
  });
});

describe('finishing a board', () => {
  it('grades by the share of waste', () => {
    expect(gradeOf(10, 10)).toBe('perfect');
    expect(gradeOf(9.9999, 10)).toBe('perfect');
    expect(gradeOf(10.029, 10)).toBe('perfect');
    expect(gradeOf(10.031, 10)).toBe('great');
    expect(gradeOf(10.19, 10)).toBe('great');
    expect(gradeOf(10.21, 10)).toBe('good');
    expect(gradeOf(10.49, 10)).toBe('good');
    expect(gradeOf(10.51, 10)).toBe('rough');
  });

  it('pays pearls for the grade, thorns, pearl pins and the boss', () => {
    expect(finish(start(), 0).result!.pearls).toBe(3);
    expect(finish(start(), 0.3).result!.pearls).toBe(2);
    expect(finish(start(), 0.9).result!.pearls).toBe(1);
    expect(finish(start(), 1.1).result!.pearls).toBe(0);
    expect(finish(boardAs('thorns'), 0).result!.pearls).toBe(4);
    expect(finish(boardAs('pearls'), 1.1, 2).result!.pearls).toBe(2 * T.PEARL_PIN_PEARLS);
    const boss = finish(boardAs('boss', { pearls: 2, earned: 5 }), 0, 1);
    expect(boss.result!.pearls).toBe(6 + T.PEARL_PIN_PEARLS);
    expect(boss.pearls).toBe(8 + T.PEARL_PIN_PEARLS);
    expect(boss.earned).toBe(11 + T.PEARL_PIN_PEARLS);
  });

  it('takes waste from the tank and gives soap back for a perfect net, up to the brim', () => {
    const wasted = finish(start({ tank: 4 }), 0.5);
    expect(wasted).toMatchObject({ phase: 'result', step: 1, perfects: 0 });
    expect(wasted.tank).toBeCloseTo(3.5);
    expect(wasted.result).toMatchObject({ refund: 0, saved: false });
    expect(wasted.result!.paid).toBeCloseTo(0.5);
    expect(finish(start({ tank: 4, tankMax: 8 }), 0).tank).toBeCloseTo(4 + T.PERFECT_REFUND);
    const full = finish(start({ tank: 7.75, tankMax: 8 }), 0);
    expect(full.tank).toBe(8);
    expect(full.result!.refund).toBeCloseTo(0.25);
    expect(finish(start({ tank: 4 }), -0.001).result!.waste).toBe(0);
  });

  it('loses the run when waste empties the tank, and pays nothing for that board', () => {
    const lost = finish(boardAs('boss', { tank: 0.5, earned: 6, step: 3 }), 0.5, 1);
    expect(lost).toMatchObject({ phase: 'lost', tank: 0, step: 3, earned: 6 });
    expect(lost.result!.pearls).toBe(0);
    expect(next(lost)).toBe(lost);
  });

  it('never loses on a perfect net', () => {
    expect(finish(start({ tank: 0.01 }), 0.05).phase).toBe('result');
  });

  it('counts streaks of perfect nets', () => {
    const run = finish(start({ streak: 2, bestStreak: 2 }), 0);
    expect(run).toMatchObject({ streak: 3, bestStreak: 3, perfects: 1 });
    expect(finish(start({ streak: 3, bestStreak: 3 }), 0.5)).toMatchObject({ streak: 0, bestStreak: 3 });
  });
});

describe('doors', () => {
  it('never show two of a kind, always a board, and as many as the workshop allows', () => {
    const seen = new Set<DoorKind>();
    for (let seed = 0; seed < 300; seed++) {
      for (const doorCount of [2, 3]) {
        const step = [1, 2, 4, 5, 6, 8, 9, 10][seed % 8]!;
        const { phase, doors } = doorsAt(step, { doorCount, pearls: 9 }, veteran(), seed);
        expect(phase).toBe('doors');
        expect(doors).toHaveLength(doorCount);
        expect(new Set(doors.map((d) => d.kind)).size).toBe(doorCount);
        expect(doors.some((d) => d.spec)).toBe(true);
        for (const d of doors) {
          seen.add(d.kind);
          expect(d.spec?.kind ?? null).toBe(d.kind === 'shop' || d.kind === 'spring' ? null : d.kind);
        }
      }
    }
    expect([...seen].sort()).toEqual(['pearls', 'plain', 'shop', 'spring', 'thorns']);
  });

  it('are the boss alone before steps 3, 7 and 11, and never elsewhere', () => {
    for (let step = 1; step < BOARDS_PER_RUN; step++) {
      const kinds = doorsAt(step, { doorCount: 3 }).doors.map((d) => d.kind);
      if ([3, 7, 11].includes(step)) expect(kinds).toEqual(['boss']);
      else expect(kinds).not.toContain('boss');
    }
  });

  it('lead only to boards after a shop or a spring, without a step', () => {
    for (let seed = 0; seed < 100; seed++) {
      for (const kind of ['shop', 'spring'] as const) {
        const visit = at(kind, { seed });
        expect(visit.step).toBe(1);
        const out = leave(visit);
        expect(out).toMatchObject({ phase: 'doors', step: 1, shop: [], sprung: 0 });
        expect(out.doors).toHaveLength(2);
        expect(out.doors.every((d) => d.spec !== null)).toBe(true);
      }
    }
  });

  it('hide a shop nobody could buy from and a spring for a full tank', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { doors } = doorsAt(1, { pearls: 0, tank: 8, tankMax: 8, doorCount: 3 }, veteran(), seed);
      expect(doors.every((d) => d.spec !== null)).toBe(true);
    }
  });

  it('grow the boards along the run', () => {
    const pins = Array.from({ length: 12 }, (_, step) => (step === 0 ? start().door! : doorsAt(step).doors.find((d) => d.spec)!).spec!.pins);
    expect(pins[0]).toBe(3);
    expect(pins[11]).toBe(9);
    expect(Math.max(...pins)).toBe(9);
    const boss = doorsAt(11).doors[0]!.spec!;
    expect(boss.thorns).toBeGreaterThan(0);
    expect(boss.pearls).toBe(1);
  });

  it('refuse an index that is not there', () => {
    const run = doorsAt(1);
    expect(chooseDoor(run, 5)).toBe(run);
    expect(chooseDoor(run, -1)).toBe(run);
  });
});

describe('the whole way', () => {
  it('goes charm, doors after a boss, and won after the last', () => {
    const charm = next(boardAs('boss', { step: 4, phase: 'result' }));
    expect(charm.phase).toBe('charm');
    expect(takeCharm(charm, 0)).toMatchObject({ phase: 'doors', charms: [charm.offer[0]], offer: [] });
    expect(takeCharm(charm, null)).toMatchObject({ phase: 'doors', charms: [] });
    expect(next(boardAs('boss', { step: 12, phase: 'result' })).phase).toBe('won');
  });

  it('ends after twelve boards whichever doors are taken', () => {
    for (let seed = 0; seed < 60; seed++) {
      const pick = (doors: Door[]): number => {
        const stop = doors.findIndex((d) => d.spec === null);
        return seed % 2 && stop >= 0 ? stop : seed % doors.length;
      };
      const states = playThrough(seed % 3 ? veteran() : frozen(newMeta()), seed, pick);
      const end = states[states.length - 1]!;
      expect(end).toMatchObject({ phase: 'won', step: 12 });
      expect(states.filter((s) => s.phase === 'result').map((s) => s.step)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      for (const s of states) {
        expect(s.tank).toBeLessThanOrEqual(s.tankMax);
        expect(s.tank).toBeGreaterThan(0);
        expect(new Set(s.charms).size).toBe(s.charms.length);
      }
    }
  });

  it('repeats exactly from a seed, and differs between seeds', () => {
    const go = (seed: number): RunState[] => playThrough(veteran(), seed, () => 0, 0.2);
    expect(go(5)).toEqual(go(5));
    expect(go(5)).not.toEqual(go(6));
  });

  it('ignores calls that do not fit the phase', () => {
    const board = start();
    for (const call of [next, leave, (r: RunState) => takeCharm(r, 0), (r: RunState) => chooseDoor(r, 0), (r: RunState) => buy(r, 0)]) {
      expect(call(board)).toBe(board);
    }
    const doors = doorsAt(1);
    expect(finishBoard(doors, { length: 1, best: 1, pearlsJoined: 0 })).toBe(doors);
    expect(chargePop(doors)).toBe(doors);
  });
});

describe('charm offers', () => {
  it('leave out held and locked charms, and shrink when few are left', () => {
    const boss = { step: 4, phase: 'result' as const };
    for (let seed = 0; seed < 50; seed++) {
      const run = next(boardAs('boss', { ...boss, seed, charms: ['straw', 'barrel'] }));
      expect(new Set(run.offer).size).toBe(3);
      for (const c of run.offer) {
        expect(T.STARTER_CHARMS).toContain(c);
        expect(['straw', 'barrel']).not.toContain(c);
      }
    }
    expect(next(boardAs('boss', { ...boss, charms: T.STARTER_CHARMS.slice(0, 6) })).offer).toHaveLength(2);
    expect(next(boardAs('boss', { ...boss, charms: [...T.STARTER_CHARMS] }))).toMatchObject({ phase: 'doors', offer: [] });
  });

  it('include charms bought in the workshop', () => {
    const meta = veteran({ charms: [...T.CHARMS] });
    const seen = new Set<CharmId>();
    for (let seed = 0; seed < 200; seed++) {
      const run = newRun(meta, seed, 0);
      next({ ...run, phase: 'result', step: 4, door: { kind: 'boss', spec: run.door!.spec } }).offer.forEach((c) => seen.add(c));
    }
    expect(seen.size).toBe(14);
  });
});

describe('the shop', () => {
  it('sells charms and soap for pearls', () => {
    const shop = at('shop', { pearls: 50, tank: 3, tankMax: 8, earned: 11 });
    expect(shop.phase).toBe('shop');
    expect(shop.shop.map((i) => i.charm === 'soap')).toEqual([false, false, true]);
    const item = shop.shop[0]!;
    const bought = frozen(buy(shop, 0));
    expect(bought.charms).toEqual([item.charm]);
    expect(bought.shop[0]!.sold).toBe(true);
    expect(bought.pearls).toBe(50 - item.price);
    expect(bought.earned).toBe(11);
    expect(buy(bought, 0)).toBe(bought);
    const soap = buy(shop, 2);
    expect(soap.tank).toBeCloseTo(3 + T.SHOP_SOAP);
    expect(soap.pearls).toBe(50 - shop.shop[2]!.price);
  });

  it('refuses without enough pearls, an unknown shelf, and soap for a full tank', () => {
    const poor = at('shop', { pearls: 0 });
    expect(buy(poor, 0)).toBe(poor);
    expect(buy(poor, 7)).toBe(poor);
    const full = at('shop', { tank: 8, tankMax: 8 });
    expect(buy(full, 2)).toBe(full);
  });
});

describe('each charm does what it says', () => {
  it('glycerin halves the price of a burst', () => {
    expect(popPrice(withCharms(['glycerin']))).toBe(0.125);
  });

  it('straw makes the first two bursts free', () => {
    let run = withCharms(['straw']);
    expect(popPrice(run)).toBe(0);
    run = frozen(chargePop(frozen(chargePop(run))));
    expect(run.tank).toBe(start().tank);
    expect(popPrice(run)).toBe(0.25);
  });

  it('barrel gives four soap and room for it', () => {
    const run = start({ phase: 'charm', offer: ['barrel'], step: 4, tank: 3 });
    const after = takeCharm(run, 0);
    expect(after.tank).toBe(7);
    expect(after.tankMax).toBe(run.tankMax + 4);
  });

  it('duck takes one thorn from each board that has any', () => {
    for (const step of [3, 7, 11]) {
      expect(doorsAt(step, { charms: ['duck'] }).doors[0]!.spec!.thorns).toBe(doorsAt(step).doors[0]!.spec!.thorns - 1);
    }
    const plain = doorsAt(1, { charms: ['duck'], doorCount: 3, pearls: 0, tank: 8 }).doors.find((d) => d.kind === 'plain')!;
    expect(plain.spec!.thorns).toBe(0);
  });

  it('ribbon gives one more soap back for a perfect net only', () => {
    expect(finish(withCharms(['ribbon'], { tank: 3, tankMax: 8 }), 0).tank).toBeCloseTo(3 + T.PERFECT_REFUND + T.CHARM.ribbonSoap);
    expect(finish(withCharms(['ribbon'], { tank: 3 }), 0.5).tank).toBeCloseTo(2.5);
  });

  it('diver adds one pearl to what a pearl pin pays', () => {
    expect(finish(withCharms(['diver']), 1.1, 2).result!.pearls).toBe(2 * (T.PEARL_PIN_PEARLS + 1));
  });

  it('sponge soaks up a quarter of the waste', () => {
    expect(finish(withCharms(['sponge'], { tank: 3 }), 1).tank).toBeCloseTo(2.25);
  });

  it('cushion forgives the first 0.4 of waste, before the sponge', () => {
    expect(finish(withCharms(['cushion'], { tank: 3 }), 0.3).tank).toBeCloseTo(3);
    expect(finish(withCharms(['cushion'], { tank: 3 }), 1).tank).toBeCloseTo(2.4);
    expect(finish(withCharms(['cushion', 'sponge'], { tank: 3 }), 1).tank).toBeCloseTo(2.55);
  });

  it('wind refills an empty tank once', () => {
    const saved = finish(withCharms(['wind'], { tank: 0.5 }), 0.9);
    expect(saved).toMatchObject({ phase: 'result', tank: 4, windUsed: true, step: 1 });
    expect(saved.result).toMatchObject({ saved: true, pearls: 1 });
    expect(finish(withCharms(['wind'], { tank: 0.5, windUsed: true }), 0.9).phase).toBe('lost');
    expect(finish(withCharms(['wind'], { tank: 3 }), 0.9)).toMatchObject({ windUsed: false });
  });

  it('kettle doubles a spring', () => {
    expect(at('spring', { tank: 1, tankMax: 8 })).toMatchObject({ phase: 'spring', tank: 1 + T.SPRING_SOAP, sprung: T.SPRING_SOAP });
    expect(at('spring', { tank: 1, tankMax: 8, charms: ['kettle'] })).toMatchObject({ tank: 1 + 2 * T.SPRING_SOAP, sprung: 2 * T.SPRING_SOAP });
    expect(at('spring', { tank: 7, tankMax: 8, charms: ['kettle'] })).toMatchObject({ tank: 8, sprung: 1 });
  });

  it('penny takes a pearl off everything in a shop, at once when bought there', () => {
    const usual = at('shop').shop.map((i) => i.price);
    expect(at('shop', { charms: ['penny'] }).shop.map((i) => i.price)).toEqual(usual.map((p) => p - 1));
    const shop = frozen({ ...at('shop'), shop: [{ charm: 'penny' as const, price: 5, sold: false }, { charm: 'soap' as const, price: 3, sold: false }] });
    expect(buy(shop, 0).shop.map((i) => i.price)).toEqual([5, 2]);
  });

  it('goggles, level and compass only show things: the run is the same with them', () => {
    const shown = finish(withCharms(['goggles', 'level', 'compass']), 0.7, 1);
    expect({ ...shown, charms: [] }).toEqual(finish(start(), 0.7, 1));
  });
});

describe('depths', () => {
  it('each make one thing harder', () => {
    expect(T.DEPTH_RULES).toHaveLength(MAX_DEPTH);
    const facts = (depth: number): Record<T.DepthRule, number> => {
      const run = frozen(newRun(veteran(), 7, depth));
      const boss = next({ ...run, phase: 'result', step: 3 }).doors[0]!.spec!;
      const spring = chooseDoor({ ...run, phase: 'doors', tank: 1, doors: [{ kind: 'spring', spec: null }] }, 0);
      return { gaps: boss.minGap, pops: popPrice(run), springs: -spring.sprung, thorns: boss.thorns, tank: -run.tank };
    };
    for (let depth = 1; depth <= MAX_DEPTH; depth++) {
      const before = facts(depth - 1), now = facts(depth);
      for (const rule of T.DEPTH_RULES) {
        if (rule === T.DEPTH_RULES[depth - 1]) expect(now[rule]).toBeGreaterThan(before[rule]);
        else expect(now[rule]).toBe(before[rule]);
      }
    }
  });
});

it('knows the three waters', () => {
  expect([0, 3, 4, 7, 8, 11, 12].map(water)).toEqual([0, 0, 1, 1, 2, 2, 2]);
});

it('banks what a lost first run earned', () => {
  const lost = finish(boardAs('plain', { tank: 0.2, earned: 9, step: 6 }), 1);
  expect(bankRun(frozen(newMeta()), lost)).toMatchObject({ bank: 9, runs: 1, wins: 0, bestStep: 6 });
});
