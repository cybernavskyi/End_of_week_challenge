import { describe, expect, it } from 'vitest';
import type { Meta, RunState, WorkshopItem } from '../../src/contracts';
import { bankRun, newMeta, parseMeta, parseRun, purchase, workshop } from '../../src/core/meta';
import { buy, chargePop, chooseDoor, finishBoard, leave, newRun, next, takeCharm } from '../../src/core/run';
import * as T from '../../src/core/tuning';

function frozen<X>(x: X): X {
  if (typeof x === 'object' && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    Object.values(x).forEach(frozen);
  }
  return x;
}
const meta = (more: Partial<Meta> = {}): Meta => frozen({ ...newMeta(), ...more });
const item = (m: Meta, id: WorkshopItem['id']): WorkshopItem => frozen(workshop(m).find((i) => i.id === id)!);

describe('banking a run', () => {
  const run = (more: Partial<RunState>): RunState => frozen({ ...newRun(newMeta(), 1, 0), earned: 14, perfects: 3, ...more });

  it('keeps all pearls earned, won or lost, spent or not', () => {
    expect(bankRun(meta({ bank: 2 }), run({ phase: 'lost', step: 6, pearls: 0 }))).toMatchObject({
      bank: 16, runs: 1, wins: 0, perfects: 3, bestStep: 6, depthOpen: 0,
    });
  });

  it('opens the next depth on a win, up to the last', () => {
    const won = { phase: 'won', step: 12 } as const;
    expect(bankRun(meta(), run(won))).toMatchObject({ wins: 1, depthOpen: 1, bestStep: 12 });
    expect(bankRun(meta({ depthOpen: 3 }), run({ ...won, depth: 1 })).depthOpen).toBe(3);
    expect(bankRun(meta({ depthOpen: 5 }), run({ ...won, depth: 5 })).depthOpen).toBe(5);
  });

  it('does nothing while the run goes on', () => {
    const m = meta();
    expect(bankRun(m, run({ phase: 'result' }))).toBe(m);
  });
});

describe('the workshop', () => {
  it('sells five upgrades, six charms and three themes', () => {
    const items = workshop(newMeta());
    expect(items.filter((i) => i.type === 'upgrade')).toHaveLength(5);
    expect(items.filter((i) => i.type === 'charm' && !i.owned)).toHaveLength(6);
    expect(items.filter((i) => i.type === 'theme' && !i.owned)).toHaveLength(3);
    for (const i of items) if (!('owned' in i && i.owned)) expect(i.price).toBeGreaterThan(0);
  });

  it('sells an upgrade level by level until the last', () => {
    let m = meta({ bank: 500 });
    let spent = 0;
    for (let level = 0; level < 3; level++) {
      const it = item(m, 'tank');
      expect(it).toMatchObject({ level, max: 3 });
      spent += it.price!;
      m = frozen(purchase(m, it));
      expect(m.upgrades.tank).toBe(level + 1);
      expect(m.bank).toBe(500 - spent);
    }
    expect(item(m, 'tank').price).toBeNull();
    expect(purchase(m, item(m, 'tank'))).toBe(m);
  });

  it('sells charms and themes once', () => {
    const m = meta({ bank: 100 });
    const wind = item(m, 'wind');
    const after = frozen(purchase(m, wind));
    expect(after.charms).toContain('wind');
    expect(after.bank).toBe(100 - wind.price!);
    expect(purchase(after, wind)).toBe(after);
    const dressed = frozen(purchase(m, item(m, 'dusk')));
    expect(dressed.themes).toEqual(['lagoon', 'dusk']);
    expect(purchase(dressed, item(m, 'dusk'))).toBe(dressed);
    expect(purchase(m, item(m, 'lagoon'))).toBe(m);
  });

  it('refuses what the bank cannot pay, whatever price the item claims', () => {
    const m = meta({ bank: 1 });
    expect(purchase(m, item(m, 'tank'))).toBe(m);
    expect(purchase(m, { type: 'charm', id: 'wind', owned: false, price: 0 })).toBe(m);
  });
});

describe('reading the workshop save', () => {
  it('returns what was written', () => {
    const m = meta({
      bank: 31, runs: 4, wins: 1, perfects: 12, bestStep: 12, depthOpen: 1, themes: ['lagoon', 'dusk'], theme: 'dusk',
      charms: [...T.STARTER_CHARMS, 'wind'], upgrades: { tank: 2, pops: 1, head: 1, door: 0, purse: 2 },
    });
    expect(parseMeta(JSON.stringify(m))).toEqual(m);
  });

  it('starts afresh from anything unreadable', () => {
    for (const json of [null, '', '{', 'null', '7', '"x"', '[]', '{}', '{"v":2,"bank":9}']) expect(parseMeta(json)).toEqual(newMeta());
  });

  it('mends each field on its own', () => {
    const broken = {
      v: 1, bank: -5, upgrades: { tank: 99, pops: 'two', head: 0.7, door: null }, charms: ['wind', 'wind', 'nonsense', 3], themes: 'all',
      theme: 'dusk', depthOpen: 77, runs: 2.9, wins: 50, perfects: null, bestStep: 40,
    };
    expect(parseMeta(JSON.stringify(broken))).toEqual({
      ...newMeta(), charms: [...T.STARTER_CHARMS, 'wind'], upgrades: { tank: 3, pops: 0, head: 0, door: 0, purse: 0 },
      depthOpen: 5, runs: 2, wins: 2, bestStep: 12,
    });
    expect(parseMeta('{"v":1,"bank":12,"upgrades":[],"charms":{}}')).toEqual({ ...newMeta(), bank: 12 });
  });
});

describe('reading a run', () => {
  const veteran = meta({ runs: 3, charms: [...T.CHARMS], upgrades: { tank: 1, pops: 1, head: 1, door: 1, purse: 2 } });

  /** States of every phase, by playing on. */
  function states(seed: number): RunState[] {
    const out: RunState[] = [newRun(veteran, seed, 2)];
    for (let i = 0; i < 100; i++) {
      const run = out[out.length - 1]!;
      if (run.phase === 'won' || run.phase === 'lost') break;
      out.push(
        run.phase === 'charm' ? takeCharm(run, 2)
        : run.phase === 'board' ? finishBoard(chargePop(run), { length: 20.1 + (seed % 5) * 0.3, best: 20, pearlsJoined: 1 })
        : run.phase === 'result' ? next(run)
        : run.phase === 'doors' ? chooseDoor(run, Math.max(0, run.doors.findIndex((d) => !d.spec)))
        : run.phase === 'shop' ? leave(buy(run, 0))
        : leave(run),
      );
    }
    return out;
  }

  it('returns what was written, in every phase', () => {
    const phases = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      for (const run of [newRun(newMeta(), seed, 0), ...states(seed)]) {
        phases.add(run.phase);
        expect(parseRun(JSON.stringify(run))).toEqual(run);
      }
    }
    expect([...phases].sort()).toEqual(['board', 'charm', 'doors', 'lost', 'result', 'shop', 'spring', 'won']);
  });

  it('goes on exactly as the unsaved run would, workshop charms included', () => {
    for (const run of states(3)) {
      const read = parseRun(JSON.stringify(run))!;
      expect(next(read)).toEqual(next(run));
      expect(leave(read)).toEqual(leave(run));
      expect(chooseDoor(read, 0)).toEqual(chooseDoor(run, 0));
    }
  });

  it('gives null when there is nothing to go on with', () => {
    const run = newRun(veteran, 1, 0);
    const bad: unknown[] = [
      null, 5, [], {}, { ...run, v: 0 }, { ...run, phase: 'party' }, { ...run, phase: 'board', door: null },
      { ...run, phase: 'board', door: { kind: 'plain', spec: null } }, { ...run, phase: 'doors', doors: [] },
      { ...run, phase: 'charm', offer: ['nonsense'] }, { ...run, phase: 'result', result: null }, { ...run, phase: 'shop', shop: [{}] },
      { ...run, phase: 'board', step: 12 }, { ...run, phase: 'won', step: 4 }, { ...run, tank: 'full' }, { ...run, tank: 0 }, { ...run, seed: null },
    ];
    for (const b of bad) expect(parseRun(JSON.stringify(b))).toBeNull();
    for (const json of [null, '', '{"v":1', 'undefined']) expect(parseRun(json)).toBeNull();
  });

  it('clamps and mends the rest', () => {
    const run = { ...newRun(veteran, 1, 0), phase: 'board' };
    const door = { kind: 'boss', spec: { seed: 1, kind: 'boss', pins: 400, thorns: -3, pearls: 'x', minGap: 9, lesson: 'nine' } };
    const read = parseRun(JSON.stringify({
      ...run, door, tank: 500, tankMax: 10, depth: 9, step: -4, pearls: 'many', charms: ['wind', 'wind', 'x'], doorCount: 12, freePops: 1e6, doors: 4,
    }))!;
    expect(read).toMatchObject({ tank: 10, tankMax: 10, depth: 5, step: 0, pearls: 0, charms: ['wind'], doorCount: 3, freePops: 2, doors: [] });
    expect(read.door!.spec).toEqual({ seed: 1, kind: 'boss', pins: 10, thorns: 0, pearls: 0, minGap: 0.2 });
  });

  it('never offers a held charm from an altered save', () => {
    const run = { ...newRun(veteran, 1, 0), charms: ['straw'], offer: ['straw', 'barrel'] };
    expect(parseRun(JSON.stringify(run))!.offer).toEqual(['barrel']);
  });
});
