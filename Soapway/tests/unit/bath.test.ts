import { describe, expect, it } from 'vitest';
import type { Pin } from '../../src/contracts';
import { solve } from '../../src/core/steiner';
import { SoapNet } from '../../src/core/net';
import { mulberry } from '../../src/core/rng';
import { Soap } from '../../src/app/bath/soap';
import { decode, EDGE, encode, MAX_PINS, preset, PRESETS, roomAt, snap, trayInHash } from '../../src/app/bath/tray';

describe('a tray in the address', () => {
  it('comes back the same, for every ready-made tray', () => {
    for (const id of PRESETS) {
      for (let seed = 1; seed <= (id === 'random' ? 200 : 1); seed++) {
        const tray = preset(id, mulberry(seed));
        expect(decode(encode(tray)), `${id} ${seed}`).toEqual(tray);
        expect(trayInHash(`#bath=${encode(tray)}`)).toEqual(tray);
      }
    }
  });

  it('is short and safe in a link', () => {
    const code = encode(preset('triangle'));
    expect(code).toMatch(/^[0-9a-z-]+$/);
    expect(code.length).toBe(1 + 4 * 10);
  });

  it('holds the corners and the middle', () => {
    const tray = { pins: [{ x: -EDGE, y: EDGE }, { x: 0, y: 0 }], thorns: [{ x: EDGE, y: -EDGE }] };
    expect(decode(encode(tray))).toEqual(tray);
  });

  const one = encode({ pins: [{ x: 1, y: 1 }], thorns: [] }).slice(1);
  const wide = (n: number): string => encode({ pins: Array.from({ length: n }, (_, i) => ({ x: (i % 4) * 2 - 3, y: Math.floor(i / 4) * 2 - 3 })), thorns: [] });
  it.each([
    ['nothing', ''],
    ['another version', `2${one}`],
    ['half a pin', `1${one.slice(0, 2)}`],
    ['capitals', `1${one.toUpperCase()}z`],
    ['strange signs', '1<b>x'],
    ['escapes', '1%20%2'],
    ['places beyond the grid', '1zzzz'],
    ['places beyond the edge', '10000'],
    ['two pins in one place', `1${one}${one}`],
    ['a thorn on a pin', `1${one}-${one}`],
    ['an empty list of thorns', `1${one}-`],
    ['eleven pins', wide(11)],
    ['five thorns', `1-${wide(5).slice(1)}`],
  ])('refuses %s', (_, code) => {
    expect(decode(code)).toBeNull();
    expect(trayInHash(`#bath=${code}`)).toBeNull();
  });

  it('knows an address without a tray from a broken one', () => {
    expect(trayInHash('')).toBeUndefined();
    expect(trayInHash('#seed=7')).toBeUndefined();
    expect(trayInHash('#seed=7&bath=1')).toEqual({ pins: [], thorns: [] });
  });
});

describe('room on the tray', () => {
  it('keeps things on it and apart, so that every tray made by hand can be linked to', () => {
    const random = mulberry(5);
    for (let round = 0; round < 60; round++) {
      const tray = { pins: [] as { x: number; y: number }[], thorns: [] as { x: number; y: number }[] };
      for (let i = 0; i < 14; i++) {
        const kind = i % 4 === 3 ? 'thorn' : 'pin';
        const p = roomAt({ x: random() * 14 - 7, y: random() * 14 - 7 }, kind, tray);
        if (p && (kind === 'pin' ? tray.pins.length < 10 : tray.thorns.length < 4)) (kind === 'pin' ? tray.pins : tray.thorns).push(snap(p));
      }
      expect(tray.pins.length).toBeGreaterThan(5);
      expect(decode(encode(tray))).toEqual(tray);
    }
  });
});

describe('moving a pin', () => {
  const pins: Pin[] = [[-3, -3], [3, -3], [0, 3]].map(([x, y], id) => ({ id, kind: 'pin', x: x!, y: y! }));
  const at = (i: number) => ({ type: 'pin' as const, pin: i, x: pins[i]!.x, y: pins[i]!.y });

  it('wakes a net at rest, keeps its films, and ends in the shortest net of the new places', () => {
    const net = new SoapNet(pins, []);
    net.draw(at(0), at(1));
    net.draw(at(1), at(2));
    net.settle();
    expect(net.settled).toBe(true);
    const to = { x: 1.5, y: 4 };
    net.movePin(2, to);
    expect(net.settled).toBe(false);
    net.settle();
    expect(net.connected).toBe(true);
    expect(net.snapshot.films).toHaveLength(3);
    expect(net.snapshot.nodes[2]).toMatchObject({ pin: 2, ...to });
    expect(net.length).toBeCloseTo(solve([pins[0]!, pins[1]!, to])!.length, 3);
  });

  it('does nothing for a pin that is not there', () => {
    const net = new SoapNet(pins, []);
    net.movePin(3, { x: 0, y: 0 });
    expect(net.settled).toBe(true);
    expect(net.snapshot.nodes).toHaveLength(3);
  });
});

describe('the soap of the Bath', () => {
  it('finds a hasty net that is joined and at best as short as the shortest', () => {
    for (const id of ['square', 'pentagon', 'hexagon', 'ladder', 'triangle'] as const) {
      const tray = preset(id);
      const soap = new Soap(tray, 1);
      const tried = new Map<string, number>();
      while (soap.pieces().length > 1 && soap.hasty(tried)) soap.net.step(0.1);
      soap.net.settle();
      expect(soap.net.connected, id).toBe(true);
      const best = solve(tray.pins)!.length;
      expect(soap.net.length, id).toBeGreaterThan(best * (1 - 1e-4));
      if (id === 'ladder' || id === 'triangle') expect(soap.net.length, id).toBeGreaterThan(best * 1.03);
    }
  });

  it('adds and removes pins without losing the other films', () => {
    const soap = new Soap(preset('square'), 1);
    soap.net.draw({ type: 'pin', pin: 0, ...soap.pin(0) }, { type: 'pin', pin: 1, ...soap.pin(1) });
    soap.net.draw({ type: 'pin', pin: 1, ...soap.pin(1) }, { type: 'pin', pin: 2, ...soap.pin(2) });
    soap.net.settle();
    const slot = soap.addPin({ x: 0, y: 0 })!;
    expect(slot).toBe(4);
    expect(soap.net.pieces).toBe(3);
    soap.removePin(0);
    soap.net.settle();
    expect(soap.slots).toEqual([1, 2, 3, 4]);
    expect(soap.net.snapshot.films).toHaveLength(1);
    expect(soap.net.pieces).toBe(3);
    expect(soap.tray().pins).toHaveLength(4);
  });

  it('takes ten pins and no more', () => {
    const soap = new Soap({ pins: [], thorns: [] }, 1);
    for (let i = 0; i < MAX_PINS; i++) expect(soap.addPin({ x: i - 4.5, y: 0 })).toBe(i);
    expect(soap.addPin({ x: 0, y: 3 })).toBeNull();
  });

  it('lets a pin that is put down on a film take hold of it', () => {
    const soap = new Soap({ pins: [{ x: -4, y: 0 }, { x: 4, y: 0 }], thorns: [] }, 1);
    soap.net.draw({ type: 'pin', pin: 0, ...soap.pin(0) }, { type: 'pin', pin: 1, ...soap.pin(1) });
    soap.net.settle();
    expect(soap.catchFilm(soap.addPin({ x: 0, y: 0.1 })!)).toBe(true);
    soap.net.settle();
    expect(soap.net.connected).toBe(true);
    expect(soap.net.length).toBeCloseTo(2 * Math.hypot(4, 0.1), 4);
  });

  it('bursts a film at rest when a thorn is put on it', () => {
    const soap = new Soap({ pins: [{ x: -4, y: 0 }, { x: 4, y: 0 }], thorns: [] }, 1);
    soap.net.draw({ type: 'pin', pin: 0, ...soap.pin(0) }, { type: 'pin', pin: 1, ...soap.pin(1) });
    soap.net.settle();
    soap.addThorn({ x: 0, y: 0 });
    expect(soap.net.step(0.05)).toMatchObject([{ type: 'pop', cause: 'thorn' }]);
    expect(soap.net.length).toBe(0);
  });
});
