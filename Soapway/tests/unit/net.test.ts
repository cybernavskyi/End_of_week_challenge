import { describe, expect, it } from 'vitest';
import type { Anchor, Pin, Thorn, Vec2 } from '../../src/contracts';
import { SoapNet } from '../../src/core/net';
import { mulberry, type Rng } from '../../src/core/rng';
import { solve } from '../../src/core/steiner';

const S3 = Math.sqrt(3);
const pinsAt = (...p: [number, number, ('pin' | 'pearl')?][]): Pin[] => p.map(([x, y, kind = 'pin'], id) => ({ id, kind, x, y }));
const pin = (net: SoapNet, i: number): Anchor => {
  const n = net.snapshot.nodes.find((q) => q.pin === i)!;
  return { type: 'pin', pin: i, x: n.x, y: n.y };
};
const film = (net: SoapNet, i: number, t = 0.5): Anchor => {
  const f = net.snapshot.films[i]!;
  const a = net.snapshot.nodes.find((q) => q.id === f.a)!;
  const b = net.snapshot.nodes.find((q) => q.id === f.b)!;
  return { type: 'film', film: f.id, t, x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
};
const link = (net: SoapNet, ...pairs: [number, number][]) => pairs.map(([a, b]) => net.draw(pin(net, a), pin(net, b)));
const junctions = (net: SoapNet) => net.snapshot.nodes.filter((n) => n.pin < 0);
const square = pinsAt([-2, -2], [2, -2], [2, 2], [-2, 2]);

/** The laws of a net at rest: 120 degrees at every junction, no less at any pin, and a forest. */
function checkRest(net: SoapNet): void {
  const { nodes, films } = net.snapshot;
  const at = new Map(nodes.map((n) => [n.id, n]));
  const size = (f: { a: number; b: number }) => Math.hypot(at.get(f.a)!.x - at.get(f.b)!.x, at.get(f.a)!.y - at.get(f.b)!.y);
  for (const n of nodes) {
    const own = films.filter((f) => f.a === n.id || f.b === n.id);
    if (n.pin < 0) expect(own.length).toBe(3);
    if (own.some((f) => size(f) < 0.02)) continue; // too short a film for its direction to be exact
    const u = own.map((f) => {
      const o = at.get(f.a === n.id ? f.b : f.a)!;
      return { x: (o.x - n.x) / size(f), y: (o.y - n.y) / size(f) };
    });
    for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) {
      const angle = (Math.acos(Math.max(-1, Math.min(1, u[i]!.x * u[j]!.x + u[i]!.y * u[j]!.y))) * 180) / Math.PI;
      if (n.pin < 0) expect(Math.abs(angle - 120)).toBeLessThan(1);
      else expect(angle).toBeGreaterThan(119);
    }
  }
}

function scatter(n: number, rng: Rng): Pin[] {
  const pins: Pin[] = [];
  while (pins.length < n) {
    const p: Vec2 = { x: rng() * 8.8 - 4.4, y: rng() * 8.8 - 4.4 };
    if (pins.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 1.3)) pins.push({ id: pins.length, kind: 'pin', ...p });
  }
  return pins;
}

describe('SoapNet', () => {
  it('starts empty and settled', () => {
    const net = new SoapNet(square, []);
    expect(net.settled).toBe(true);
    expect(net.pieces).toBe(4);
    expect(net.connected).toBe(false);
    expect(net.length).toBe(0);
    expect(net.step(0.016)).toEqual([]);
  });

  it('zips two films at a pin and rests at the Fermat point', () => {
    const net = new SoapNet(pinsAt([0, 0], [3, 0], [0, 4]), []);
    link(net, [0, 1], [0, 2]);
    expect(net.settled).toBe(false);
    expect(net.settle().map((e) => e.type)).toEqual(['zip']);
    expect(net.settled).toBe(true);
    expect(net.connected).toBe(true);
    expect(net.length).toBeCloseTo(Math.sqrt(25 + 12 * S3), 5);
    checkRest(net);
  });

  it('leaves films at a pin alone when they are 120 degrees or more apart', () => {
    const net = new SoapNet(pinsAt([-3, 0], [0, 0.5], [3, 0]), []);
    link(net, [0, 1], [1, 2]);
    expect(net.settle()).toEqual([]);
    expect(junctions(net).length).toBe(0);
  });

  it('merges a junction into a pin whose angle is wide', () => {
    const net = new SoapNet(pinsAt([-3, 0], [0, 0.5], [3, 0]), []);
    link(net, [0, 2]);
    expect(net.draw(film(net, 0), pin(net, 1)).ok).toBe(true);
    expect(junctions(net).length).toBe(1);
    net.settle();
    expect(junctions(net).length).toBe(0);
    expect(net.length).toBeCloseTo(2 * Math.hypot(3, 0.5), 6);
  });

  it('wobbles past the rest point a little, and only a little', () => {
    const pins = pinsAt([-3, -2.1], [3.2, -1.7], [-0.3, 3.1]);
    const goal = solve(pins)!.nodes[3]!;
    const net = new SoapNet(pins, []);
    link(net, [0, 1], [0, 2]);
    const away: number[] = [];
    let time = 0;
    for (; !net.settled && time < 3; time += 1 / 60) {
      net.step(1 / 60);
      away.push(Math.hypot(junctions(net)[0]!.x - goal.x, junctions(net)[0]!.y - goal.y));
    }
    const first = away.findIndex((d, i) => i > 0 && d < away[i - 1]! && d <= away[i + 1]!);
    const overshoot = Math.max(...away.slice(first));
    expect(overshoot).toBeGreaterThan(0.08);
    expect(overshoot).toBeLessThan(0.5);
    expect(time).toBeLessThan(1.5);
  });

  it('bursts the longest old film when a ring closes', () => {
    const net = new SoapNet(pinsAt([-4, 0], [0, 1], [4.2, 0]), []);
    link(net, [0, 1], [1, 2]);
    expect(net.closesRing(pin(net, 0), pin(net, 2))).toBe(true);
    expect(net.snapshot.films.length).toBe(2);
    const r = net.draw(pin(net, 0), pin(net, 2));
    expect(r).toMatchObject({ ok: true, ring: true });
    const pops = net.step(1e-4).filter((e) => e.type === 'pop');
    // 1-2 (4.32) was the longest old film; the new one (8.2) is longer but stays
    expect(pops).toEqual([{ type: 'pop', cause: 'ring', a: expect.anything(), b: expect.anything() }]);
    const xs = pops.flatMap((e) => (e.type === 'pop' ? [e.a.x, e.b.x] : [])).sort((a, b) => a - b);
    expect(xs).toEqual([0, 4.2]);
    net.settle();
    expect(net.connected).toBe(true);
  });

  it('names the films a draw would burst, and changes nothing by asking', () => {
    const net = new SoapNet(pinsAt([-4, 0], [0, 1], [4.2, 0]), []);
    const [, second] = link(net, [0, 1], [1, 2]);
    const before = JSON.stringify(net.snapshot.films.map((f) => [f.id, f.a, f.b]));
    expect(net.doomed(pin(net, 0), pin(net, 2))).toEqual([second!.ok && second!.film]);
    expect(net.doomed(pin(net, 0), pin(net, 1))).toEqual([]);
    expect(JSON.stringify(net.snapshot.films.map((f) => [f.id, f.a, f.b]))).toBe(before);
    expect(net.snapshot.nodes.length).toBe(3);
  });

  it('dooms nothing when the draw closes no ring or is refused', () => {
    const net = new SoapNet(square, [{ x: 0, y: 0, r: 0.4 }]);
    link(net, [0, 1]);
    expect(net.doomed(pin(net, 1), pin(net, 2))).toEqual([]);
    link(net, [1, 2]);
    expect(net.draw(pin(net, 0), pin(net, 2))).toEqual({ ok: false, reason: 'thorn' });
    expect(net.doomed(pin(net, 0), pin(net, 2))).toEqual([]);
  });

  it('then bursts exactly the films it named, in 200 random games', () => {
    let rings = 0;
    let chains = 0;
    let halves = 0;
    for (let s = 0; s < 200; s++) {
      const rng = mulberry(9000 + s);
      const pins = scatter(4 + Math.floor(rng() * 6), rng);
      const thorns: Thorn[] = [{ x: rng() * 6 - 3, y: rng() * 6 - 3, r: 0.45 }].filter(
        (t) => s % 3 === 0 && pins.every((p) => Math.hypot(p.x - t.x, p.y - t.y) > 0.9),
      );
      const net = new SoapNet(pins, thorns);
      const anchor = (): Anchor => {
        const n = net.snapshot.films.length;
        return n && rng() < 0.4 ? film(net, Math.floor(rng() * n), rng()) : pin(net, Math.floor(rng() * pins.length));
      };
      for (let i = 0; i < 25; i++) {
        net.step(rng() * 0.1); // often still moving, so that some junctions hold two films
        const at = new Map(net.snapshot.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
        const old = new Map(net.snapshot.films.map((f) => [f.id, [at.get(f.a)!, at.get(f.b)!] as const]));
        const from = anchor();
        const to = anchor();
        const named = net.doomed(from, to);
        expect([...old.keys()]).toEqual(net.snapshot.films.map((f) => f.id));
        const cut = [from, net.aim(from, to)].flatMap((a) => (a.type === 'film' ? [a.film] : []));
        const r = net.draw(from, to);
        expect(named.length > 0).toBe(r.ok && r.ring);
        const left = new Set(net.snapshot.films.map((f) => f.id));
        const gone = [...old.keys()].filter((id) => !left.has(id));
        // A film cut by an end of the new one may lose either part; the part that stays can keep the id.
        expect(gone.filter((id) => !named.includes(id))).toEqual([]);
        expect(named.filter((id) => left.has(id) && !cut.includes(id))).toEqual([]);
        if (!named.length) continue;
        rings++;
        if (named.length > 1) chains++;
        if (named.some((id) => cut.includes(id))) halves++;
        const now = new Map(net.snapshot.nodes.map((n) => [n.id, n]));
        const size = [...old].reduce((t, [, [a, b]]) => t + Math.hypot(a.x - b.x, a.y - b.y), 0);
        const fresh = net.snapshot.films.find((f) => r.ok && f.id === r.film)!;
        const kept = net.length - Math.hypot(now.get(fresh.a)!.x - now.get(fresh.b)!.x, now.get(fresh.a)!.y - now.get(fresh.b)!.y);
        const lost = size - kept;
        const namedSize = named.reduce((t, id) => t + Math.hypot(old.get(id)![0].x - old.get(id)![1].x, old.get(id)![0].y - old.get(id)![1].y), 0);
        if (named.some((id) => cut.includes(id))) expect(lost).toBeLessThan(namedSize + 1e-9);
        else expect(lost).toBeCloseTo(namedSize, 9);
        expect(lost).toBeGreaterThan(0);
      }
    }
    expect(rings).toBeGreaterThan(500);
    expect(chains).toBeGreaterThan(10);
    expect(halves).toBeGreaterThan(50);
  });

  it('sees no ring between separate pieces', () => {
    const net = new SoapNet(square, []);
    link(net, [0, 1]);
    expect(net.closesRing(pin(net, 1), pin(net, 2))).toBe(false);
    expect(net.draw(pin(net, 1), pin(net, 2))).toMatchObject({ ok: true, ring: false });
    expect(net.pieces).toBe(2);
  });

  it('refuses both ends on one pin or one film', () => {
    const net = new SoapNet(square, []);
    link(net, [0, 1]);
    const same = { ok: false, reason: 'same' };
    expect(net.draw(pin(net, 0), pin(net, 0))).toEqual(same);
    expect(net.draw(film(net, 0, 0.2), film(net, 0, 0.8))).toEqual(same);
    expect(net.draw(film(net, 0, 0.5), pin(net, 1))).toEqual(same);
    expect(net.draw(pin(net, 1), pin(net, 0))).toEqual(same);
    expect(net.snapshot.films.length).toBe(1);
    expect(net.snapshot.nodes.length).toBe(4);
  });

  it('refuses a line through a thorn and changes nothing', () => {
    const net = new SoapNet(square, [{ x: 0, y: 0, r: 0.4 }]);
    link(net, [0, 1]);
    net.settle();
    expect(net.draw(pin(net, 0), pin(net, 2))).toEqual({ ok: false, reason: 'thorn' });
    expect(net.draw(film(net, 0, 0.9), pin(net, 3)).ok).toBe(false);
    expect(net.snapshot.films.length).toBe(1);
    expect(net.snapshot.nodes.length).toBe(4);
    expect(net.settled).toBe(true);
  });

  it('bursts a film that slides onto a thorn', () => {
    // 0-1 and 0-2 zip and their junction moves into the thorn.
    const net = new SoapNet(pinsAt([0, 0], [4, 1.2], [4, -1.2]), [{ x: 2.9, y: 0, r: 0.35 }]);
    expect(link(net, [0, 1], [0, 2]).every((r) => r.ok)).toBe(true);
    const events = net.settle();
    expect(events.some((e) => e.type === 'pop' && e.cause === 'thorn')).toBe(true);
    expect(net.connected).toBe(false);
    expect(net.settled).toBe(true);
  });

  it('straightens the two films left at a junction into one', () => {
    const net = new SoapNet(pinsAt([-2, -1], [2, -1], [0, 2.5]), []);
    link(net, [0, 1], [0, 2]);
    net.settle();
    const top = net.snapshot.nodes.find((n) => n.pin === 2)!.id;
    const f = net.snapshot.films.find((q) => q.a === top || q.b === top)!;
    expect(net.pop(f.id)).toBe(true);
    expect(net.pop(f.id)).toBe(false);
    const events = net.settle();
    expect(events).toMatchObject([{ type: 'pop', cause: 'hand' }]);
    expect(junctions(net).length).toBe(0);
    expect(net.snapshot.films.length).toBe(1);
    expect(net.length).toBeCloseTo(4, 9);
  });

  it('swaps partners when an arrangement cannot stand', () => {
    // A flat box joined by its long sides: junctions would sit left and right only if it were nearly square.
    const net = new SoapNet(pinsAt([-4, -1], [4, -1], [4, 1], [-4, 1]), []);
    link(net, [0, 1], [3, 2]);
    net.draw(film(net, 0), film(net, 1));
    const events = net.settle();
    expect(events.filter((e) => e.type === 'flip').length).toBe(1);
    expect(net.length).toBeCloseTo(8 + 2 * S3, 5);
    checkRest(net);
  });

  it('counts pieces of required pins and pearl pins joined to them', () => {
    const net = new SoapNet(pinsAt([-3, 0], [3, 0], [-1, 3, 'pearl'], [1, 3, 'pearl']), []);
    expect(net.pieces).toBe(2);
    link(net, [2, 3]);
    expect(net.pearlsJoined).toBe(0);
    link(net, [0, 1]);
    expect(net.connected).toBe(true);
    link(net, [1, 2]);
    net.settle();
    expect(net.pearlsJoined).toBe(2);
    expect(net.pieces).toBe(1);
  });

  it('stops a pulled film at the first thing it touches', () => {
    const net = new SoapNet(pinsAt([-3, 0], [3, 0], [0, 3], [0, -3], [0, 0.1]), []);
    // the pin in the middle catches a film pulled over it
    expect(net.aim(pin(net, 0), pin(net, 1))).toMatchObject({ type: 'pin', pin: 4 });
    link(net, [2, 1]);
    // a film in the way catches it too, and the pin behind is not reached
    const film0 = net.aim({ type: 'pin', pin: 4, x: 0, y: 0.1 }, { type: 'pin', pin: 1, x: 3, y: 0 });
    expect(film0).toMatchObject({ type: 'pin', pin: 1 });
    const up = new SoapNet(pinsAt([-3, 0], [3, 0], [0, 3], [0, -3]), []);
    link(up, [0, 1]);
    expect(up.aim(pin(up, 2), pin(up, 3))).toMatchObject({ type: 'film', x: 0, y: 0 });
    expect(up.closesRing(pin(up, 2), pin(up, 3))).toBe(false);
    link(up, [2, 3]);
    up.settle();
    expect(up.pieces).toBe(2);
    checkRest(up);
  });

  it('joins films that drift into each other, and lets no two cross at rest', () => {
    const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    for (let s = 0; s < 150; s++) {
      const rng = mulberry(900 + s);
      const pins = scatter(9, rng);
      const net = new SoapNet(pins, []);
      for (let i = 0; i < 25; i++) {
        net.draw(pin(net, Math.floor(rng() * 9)), pin(net, Math.floor(rng() * 9)));
        net.step(0.1);
      }
      net.settle();
      const at = new Map(net.snapshot.nodes.map((n) => [n.id, n]));
      const segs = net.snapshot.films.map((f) => [at.get(f.a)!, at.get(f.b)!] as const);
      for (const [i, [a, b]] of segs.entries()) for (const [c, d] of segs.slice(i + 1)) {
        if (a === c || a === d || b === c || b === d) continue;
        expect(cross(a, b, c) * cross(a, b, d) < -1e-9 && cross(c, d, a) * cross(c, d, b) < -1e-9).toBe(false);
      }
    }
  });

  it('finds anchors: a pin wins over a nearer film', () => {
    const net = new SoapNet(square, []);
    link(net, [0, 1]);
    expect(net.anchorAt({ x: -1.6, y: -1.95 }, 0.5)).toMatchObject({ type: 'pin', pin: 0 });
    expect(net.anchorAt({ x: 0, y: -1.8 }, 0.5)).toMatchObject({ type: 'film', t: 0.5, x: 0, y: -2 });
    expect(net.anchorAt({ x: 0, y: 0 }, 0.5)).toBeNull();
  });

  it('clears', () => {
    const net = new SoapNet(square, []);
    link(net, [0, 1], [1, 2]);
    net.settle();
    net.clear();
    expect(net.snapshot.films.length).toBe(0);
    expect(net.snapshot.nodes.length).toBe(4);
    expect(net.settled).toBe(true);
    expect(link(net, [0, 1])[0]!.ok).toBe(true);
  });

  it('survives 200 random games: no NaN, always comes to rest, never beats the solver', () => {
    const rests: number[] = [];
    for (let s = 0; s < 200; s++) {
      const rng = mulberry(5000 + s);
      const pins = scatter(3 + Math.floor(rng() * 8), rng);
      const thorns: Thorn[] = [{ x: rng() * 6 - 3, y: rng() * 6 - 3, r: 0.45 }].filter(
        (t) => s % 3 === 0 && pins.every((p) => Math.hypot(p.x - t.x, p.y - t.y) > 0.9),
      );
      const best = solve(pins)!.length;
      const net = new SoapNet(pins, thorns);
      const anchor = (): Anchor => {
        const n = net.snapshot.films.length;
        return n && rng() < 0.4 ? film(net, Math.floor(rng() * n), rng()) : pin(net, Math.floor(rng() * pins.length));
      };
      for (let i = 0; i < 20; i++) {
        const films = net.snapshot.films;
        if (films.length && rng() < 0.2) net.pop(films[Math.floor(rng() * films.length)]!.id);
        else net.draw(anchor(), anchor());
        for (let k = 0; k < 4; k++) net.step(rng() * 0.1);
        expect(Number.isFinite(net.length)).toBe(true);
        expect(net.snapshot.films.length).toBeLessThan(net.snapshot.nodes.length);
      }
      let time = 0;
      for (; !net.settled && time < 10; time += 1 / 60) net.step(1 / 60);
      expect(net.settled).toBe(true);
      rests.push(time);
      const before = net.length;
      net.step(0.1);
      expect(net.length).toBe(before);
      checkRest(net);
      if (net.connected) expect(before).toBeGreaterThan(best * (1 - 2e-6));
    }
    rests.sort((a, b) => a - b);
    expect(rests[100]!).toBeLessThan(1);
  });
});
