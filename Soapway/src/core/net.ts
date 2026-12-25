// The soap. A forest of films between fixed pins and free junctions; surface tension pulls every
// junction along the sum of the unit vectors of its films. See "The soap" in architecture.md.

import type {
  Anchor, DrawResult, Film, NetEvent, NetNode, NetSnapshot, Pin, PopCause, SoapNetApi, Thorn, Vec2,
} from '../contracts';
import { crossing, hitsThorn, lerp, nearestT, pull, segDist } from './geom';

/** Inertia and drag of a junction: a damped swing that dies in about a second. */
const MASS = 0.0012;
const DRAG = 0.017;
/** Longest inner time step, seconds. */
const STEP = 1 / 120;
/** Distance at which a junction can merge with a pin or change partners with another. */
const NEAR = 0.05;
/** Below this a film is too short for its direction to mean much. */
const TINY = 0.02;
/** A pair of films at a pin zips above this pull; it merges back at 1. */
const ZIP = 1.002;
/** A film pulled this close past a pin catches on it. */
const CATCH = 0.18;
/** At rest: every junction slower than this (units per second) for QUIET steps on end. */
const STILL = 0.005;
const QUIET = 8;

interface Node extends NetNode {
  vx: number;
  vy: number;
  films: Link[];
  /** scratch for the linear solve */
  diag: number;
  rx: number;
  ry: number;
  up: Node | null;
  upW: number;
  mark: number;
}

interface Link extends Film {
  na: Node;
  nb: Node;
}

function other(f: Link, n: Node): Node {
  return f.na === n ? f.nb : f.na;
}

function lengthOf(f: Link): number {
  return Math.hypot(f.na.x - f.nb.x, f.na.y - f.nb.y);
}

function isFree(n: Node): boolean {
  return n.pin < 0;
}

export class SoapNet implements SoapNetApi {
  readonly snapshot: NetSnapshot;
  private readonly pins: readonly Pin[];
  private readonly thorns: readonly Thorn[];
  private readonly nodes: Node[] = [];
  private readonly films: Link[] = [];
  /** free junctions, parents before children */
  private order: Node[] = [];
  private dirty = true;
  private nextNode = 0;
  private nextFilm = 0;
  private quiet = QUIET;
  private stamp = 0;
  private events: NetEvent[] = [];

  constructor(pins: readonly Pin[], thorns: readonly Thorn[]) {
    this.pins = pins;
    this.thorns = thorns;
    pins.forEach((p, i) => this.addNode(p.x, p.y, i));
    this.snapshot = { nodes: this.nodes, films: this.films };
  }

  // ------------------------------------------------------------ what it shows

  get length(): number {
    let sum = 0;
    for (const f of this.films) sum += lengthOf(f);
    return sum;
  }

  get settled(): boolean {
    return this.quiet >= QUIET;
  }

  get pieces(): number {
    return this.census().pieces;
  }

  get connected(): boolean {
    return this.census().pieces <= 1;
  }

  get pearlsJoined(): number {
    return this.census().pearls;
  }

  /** Counts pieces among the required pins, and the pearl pins in the piece of the first of them once all are one. */
  private census(): { pieces: number; pearls: number } {
    const mark = ++this.stamp;
    let pieces = 0;
    let pearls = 0;
    for (let i = 0; i < this.pins.length; i++) {
      const start = this.nodes[i]!;
      if (this.pins[i]!.kind !== 'pin' || start.mark === mark) continue;
      pieces++;
      start.mark = mark;
      const stack = [start];
      for (let n = stack.pop(); n; n = stack.pop()) {
        if (n.pin >= 0 && this.pins[n.pin]!.kind === 'pearl') pearls++;
        for (const f of n.films) {
          const o = other(f, n);
          if (o.mark !== mark) {
            o.mark = mark;
            stack.push(o);
          }
        }
      }
    }
    return { pieces, pearls };
  }

  anchorAt(p: Vec2, radius: number): Anchor | null {
    let best = radius;
    let found: Anchor | null = null;
    for (let i = 0; i < this.pins.length; i++) {
      const n = this.nodes[i]!;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d <= best) {
        best = d;
        found = { type: 'pin', pin: i, x: n.x, y: n.y };
      }
    }
    if (found) return found;
    for (const f of this.films) {
      const d = segDist(p, f.na, f.nb);
      if (d <= best) {
        best = d;
        const t = nearestT(p, f.na, f.nb);
        found = { type: 'film', film: f.id, t, ...lerp(f.na, f.nb, t) };
      }
    }
    return found;
  }

  // ------------------------------------------------------------ what a player does

  /** Where a film pulled from one anchor towards another really ends: at the first pin or film it touches. */
  aim(from: Anchor, to: Anchor): Anchor {
    const pa = this.place(from);
    const pb = this.place(to);
    if (!pa || !pb || this.isSame(from, to)) return to;
    let first = 1 - 1e-6;
    let found = to;
    for (let i = 0; i < this.pins.length; i++) {
      const n = this.nodes[i]!;
      if ((from.type === 'pin' && from.pin === i) || (to.type === 'pin' && to.pin === i)) continue;
      const t = nearestT(n, pa, pb);
      if (t <= 0 || t >= first || segDist(n, pa, pb) > CATCH) continue;
      const pin: Anchor = { type: 'pin', pin: i, x: n.x, y: n.y };
      if (this.isSame(from, pin)) continue;
      first = t;
      found = pin;
    }
    for (const f of this.films) {
      const hit = crossing(pa, pb, f.na, f.nb);
      if (!hit || hit.t >= first) continue;
      const film: Anchor = { type: 'film', film: f.id, t: hit.s, ...lerp(f.na, f.nb, hit.s) };
      if (this.isSame(from, film)) continue;
      first = hit.t;
      found = film;
    }
    return found;
  }

  closesRing(from: Anchor, target: Anchor): boolean {
    const to = this.aim(from, target);
    if (this.isSame(from, to)) return false;
    const a = this.touch(from);
    const b = this.touch(to);
    return a !== null && b !== null && this.path(a, b) !== null;
  }

  /**
   * Ids of the films that would burst if this were drawn now; empty if nothing would, a refused draw included.
   * An end on a film cuts that film in two, and the ring may burst only one of the parts: its id stands for either.
   */
  doomed(from: Anchor, target: Anchor): readonly number[] {
    const to = this.aim(from, target);
    const pa = this.place(from);
    const pb = this.place(to);
    if (!pa || !pb || this.isSame(from, to) || hitsThorn(pa, pb, this.thorns) || !this.closesRing(from, to)) return [];
    // Drawn on a copy, so that the answer is draw's own.
    const twin = this.copy();
    const cut = new Map<number, number>();
    const grip = (end: Anchor) => {
      if (end.type === 'film') cut.set(twin.nextFilm, end.film);
      return twin.grip(end);
    };
    const a = grip(from);
    const b = grip(to);
    const old = twin.path(a, b);
    if (!old) return [];
    twin.addFilm(a, b);
    return twin.longest(old).map((f) => cut.get(f.id) ?? f.id);
  }

  draw(from: Anchor, target: Anchor): DrawResult {
    const to = this.aim(from, target);
    const pa = this.place(from);
    const pb = this.place(to);
    if (!pa || !pb || this.isSame(from, to)) return { ok: false, reason: 'same' };
    if (hitsThorn(pa, pb, this.thorns)) return { ok: false, reason: 'thorn' };
    const a = this.grip(from);
    const b = this.grip(to);
    const old = this.path(a, b);
    const film = this.addFilm(a, b);
    if (old) this.breakRing(old);
    this.quiet = 0;
    return { ok: true, film: film.id, ring: old !== null };
  }

  /** A ring cannot stand: of the films that were there before, the longest bursts. */
  private breakRing(old: readonly Link[]): void {
    this.burst(this.longest(old), 'ring');
  }

  private longest(old: readonly Link[]): Link[] {
    let longest: Link[] = [];
    let most = -1;
    for (const f of old) {
      const chain = this.chain(f);
      const l = chain.reduce((s, c) => s + lengthOf(c), 0);
      if (l > most) {
        most = l;
        longest = chain;
      }
    }
    return longest;
  }

  pop(film: number): boolean {
    const f = this.films.find((x) => x.id === film);
    if (!f) return false;
    this.burst(this.chain(f), 'hand');
    this.quiet = 0;
    return true;
  }

  /** Puts a pin somewhere else with its films on it; the soap follows in the steps after. */
  movePin(pin: number, to: Vec2): void {
    const n = pin < this.pins.length ? this.nodes[pin] : undefined;
    if (!n) return;
    n.x = to.x;
    n.y = to.y;
    this.quiet = 0;
  }

  clear(): void {
    this.films.length = 0;
    this.nodes.length = this.pins.length;
    for (const n of this.nodes) n.films.length = 0;
    this.order = [];
    this.dirty = true;
    this.quiet = QUIET;
    this.events = [];
  }

  /** Both ends on one pin, or on one film (its end pins belong to it). */
  private isSame(from: Anchor, to: Anchor): boolean {
    if (from.type === 'pin' && to.type === 'pin' && from.pin === to.pin) return true;
    const film = from.type === 'film' ? from : to.type === 'film' ? to : null;
    if (!film) {
      const a = this.touch(from);
      const b = this.touch(to);
      return !!a && !!b && a.films.some((f) => this.chainEnds(this.chain(f)).includes(b));
    }
    const link = this.films.find((f) => f.id === film.film);
    if (!link) return true;
    const chain = this.chain(link);
    const rest = film === from ? to : from;
    if (rest.type === 'film') return chain.some((f) => f.id === rest.film);
    return this.chainEnds(chain).includes(this.nodes[rest.pin]!);
  }

  /** Where an anchor is now (films may have moved since it was taken). */
  private place(a: Anchor): Vec2 | null {
    if (a.type === 'pin') return this.nodes[a.pin] && a.pin < this.pins.length ? this.nodes[a.pin]! : null;
    const f = this.films.find((x) => x.id === a.film);
    return f ? lerp(f.na, f.nb, this.gripT(f, a.t)) : null;
  }

  private gripT(f: Link, t: number): number {
    const room = Math.min(1 / 3, TINY / Math.max(lengthOf(f), 1e-9));
    return Math.max(room, Math.min(1 - room, Number.isFinite(t) ? t : 0.5));
  }

  /** Some node of the anchor's piece. */
  private touch(a: Anchor): Node | null {
    if (a.type === 'pin') return this.nodes[a.pin] ?? null;
    return this.films.find((x) => x.id === a.film)?.na ?? null;
  }

  /** The node an anchor stands for, made by splitting its film if need be. */
  private grip(a: Anchor): Node {
    if (a.type === 'pin') return this.nodes[a.pin]!;
    const f = this.films.find((x) => x.id === a.film)!;
    return this.split(f, lerp(f.na, f.nb, this.gripT(f, a.t)));
  }

  private split(f: Link, p: Vec2): Node {
    const mid = this.addNode(p.x, p.y, -1);
    const end = f.nb;
    this.reattach(f, end, mid);
    this.addFilm(mid, end);
    return mid;
  }

  // ------------------------------------------------------------ time

  step(dt: number): NetEvent[] {
    if (dt > 0 && Number.isFinite(dt) && !this.settled) {
      const total = Math.min(dt, 0.25);
      const n = Math.ceil(total / STEP - 1e-9);
      for (let i = 0; i < n && !this.settled; i++) this.advance(total / n);
    }
    return this.takeEvents();
  }

  settle(): NetEvent[] {
    for (let round = 0; round < 20 && !this.settled; round++) {
      for (let i = 0; i < 1200 && !this.settled; i++) this.advance(STEP);
      // Polish: the same pull without inertia or drag, which lands on the rest point.
      for (let i = 0; i < 40; i++) {
        this.relax(0, 0, STEP);
        if (this.rules()) {
          this.quiet = 0;
          break;
        }
      }
      for (const n of this.nodes) n.vx = n.vy = 0;
    }
    return this.takeEvents();
  }

  private takeEvents(): NetEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private advance(h: number): void {
    this.relax(MASS / (h * h), DRAG / h, h);
    const changed = this.rules();
    let calm = !changed;
    for (const n of this.nodes) {
      if (isFree(n) && (n.films.length < 3 || Math.hypot(n.vx, n.vy) > STILL)) calm = false;
    }
    this.quiet = calm ? this.quiet + 1 : 0;
  }

  /**
   * One implicit step. With the weight 1/length held for the step, tension is linear, and the system
   * is a tree, solved leaves first. Stable for any step; with mass = drag = 0 it is Smith's iteration.
   */
  private relax(mass: number, drag: number, h: number): void {
    if (this.dirty) this.sort();
    const order = this.order;
    for (const n of order) {
      n.diag = mass + drag;
      n.rx = mass * (n.x + h * n.vx) + drag * n.x;
      n.ry = mass * (n.y + h * n.vy) + drag * n.y;
      for (const f of n.films) {
        const w = 1 / Math.max(lengthOf(f), 1e-7);
        const o = other(f, n);
        n.diag += w;
        if (!isFree(o)) {
          n.rx += w * o.x;
          n.ry += w * o.y;
        } else if (o === n.up) n.upW = w;
      }
    }
    for (let i = order.length - 1; i >= 0; i--) {
      const n = order[i]!;
      if (!n.up) continue;
      const k = n.upW / n.diag;
      n.up.diag -= k * n.upW;
      n.up.rx += k * n.rx;
      n.up.ry += k * n.ry;
    }
    for (const n of order) {
      const x = (n.rx + (n.up ? n.upW * n.up.x : 0)) / n.diag;
      const y = (n.ry + (n.up ? n.upW * n.up.y : 0)) / n.diag;
      n.vx = (x - n.x) / h;
      n.vy = (y - n.y) / h;
      n.x = x;
      n.y = y;
    }
  }

  private sort(): void {
    this.dirty = false;
    this.order = [];
    const mark = ++this.stamp;
    for (const root of this.nodes) {
      if (!isFree(root) || root.mark === mark) continue;
      root.mark = mark;
      root.up = null;
      const stack = [root];
      for (let n = stack.pop(); n; n = stack.pop()) {
        this.order.push(n);
        for (const f of n.films) {
          const o = other(f, n);
          if (!isFree(o) || o.mark === mark) continue;
          o.mark = mark;
          o.up = n;
          stack.push(o);
        }
      }
    }
  }

  // ------------------------------------------------------------ changes of arrangement

  /** Applies the rules until none fires; true if any did. */
  private rules(): boolean {
    let any = false;
    for (let i = 0; i < 60; i++) {
      if (!(this.ruleThorn() || this.ruleStraight() || this.ruleMerge() || this.ruleFlip() || this.ruleCross() || this.ruleZip())) return any;
      any = true;
    }
    return any;
  }

  private ruleThorn(): boolean {
    if (!this.thorns.length) return false;
    for (const f of this.films) {
      if (hitsThorn(f.na, f.nb, this.thorns)) {
        this.burst(this.chain(f), 'thorn');
        return true;
      }
    }
    return false;
  }

  /** Two films that drift across each other join there; ruleFlip then parts them the short way. */
  private ruleCross(): boolean {
    for (let i = 0; i < this.films.length; i++) {
      const f = this.films[i]!;
      for (let j = i + 1; j < this.films.length; j++) {
        const g = this.films[j]!;
        if (f.na === g.na || f.na === g.nb || f.nb === g.na || f.nb === g.nb) continue;
        const hit = crossing(f.na, f.nb, g.na, g.nb);
        if (!hit) continue;
        const at = lerp(f.na, f.nb, hit.t);
        const old = this.path(f.na, g.na);
        const a = this.split(f, at);
        const b = this.split(g, at);
        const ring = old ? this.path(a, b) : null;
        this.addFilm(a, b);
        if (ring) this.breakRing(ring);
        return true;
      }
    }
    return false;
  }

  /** A junction with two films left becomes a point of one film once that film is straight. */
  private ruleStraight(): boolean {
    for (const n of this.nodes) {
      if (!isFree(n) || n.films.length !== 2) continue;
      const [f, g] = n.films as [Link, Link];
      const a = other(f, n);
      const b = other(g, n);
      if (segDist(n, a, b) > TINY && lengthOf(f) > NEAR && lengthOf(g) > NEAR) continue;
      const [keep, drop] = lengthOf(f) >= lengthOf(g) ? [f, g] : [g, f];
      const end = other(drop, n);
      this.removeFilm(drop);
      this.reattach(keep, n, end);
      this.removeNode(n);
      return true;
    }
    return false;
  }

  private ruleMerge(): boolean {
    for (const f of this.films) {
      const l = lengthOf(f);
      if (l > NEAR || isFree(f.na) === isFree(f.nb)) continue;
      const j = isFree(f.na) ? f.na : f.nb;
      const p = other(f, j);
      if (j.films.length !== 3) continue;
      const [a, b] = j.films.filter((g) => g !== f).map((g) => other(g, j)) as [Node, Node];
      const hold = pull(p, a, b);
      let merge = hold <= 1;
      if (!merge && l < TINY) {
        // Another film of the pin pulls one of the two harder: let go, so that those can zip.
        for (const g of p.films) {
          if (g === f) continue;
          const c = other(g, p);
          if (Math.max(pull(p, a, c), pull(p, b, c)) > hold + 0.01) merge = true;
        }
      }
      if (!merge) continue;
      this.removeFilm(f);
      for (const g of [...j.films]) this.reattach(g, j, p);
      this.removeNode(j);
      return true;
    }
    return false;
  }

  private ruleFlip(): boolean {
    for (const f of this.films) {
      const a = f.na;
      const b = f.nb;
      if (!isFree(a) || !isFree(b) || a.films.length !== 3 || b.films.length !== 3 || lengthOf(f) > NEAR) continue;
      const at = lerp(a, b, 0.5);
      const [f1, f2] = a.films.filter((g) => g !== f) as [Link, Link];
      const [f3, f4] = b.films.filter((g) => g !== f) as [Link, Link];
      const u = [other(f1, a), other(f2, a), other(f3, b), other(f4, b)].map((n) => {
        const l = Math.hypot(n.x - at.x, n.y - at.y) || 1e-12;
        return { x: (n.x - at.x) / l, y: (n.y - at.y) / l };
      }) as [Vec2, Vec2, Vec2, Vec2];
      const split = (i: Vec2, j: Vec2, k: Vec2, l: Vec2) => ({ x: (i.x + j.x - k.x - l.x) / 2, y: (i.y + j.y - k.y - l.y) / 2 });
      const now = split(u[0], u[1], u[2], u[3]);
      if (Math.hypot(now.x, now.y) > 1) continue;
      const s13 = split(u[0], u[2], u[1], u[3]);
      const s14 = split(u[0], u[3], u[1], u[2]);
      const l13 = Math.hypot(s13.x, s13.y);
      const l14 = Math.hypot(s14.x, s14.y);
      const [s, l, moved] = l13 >= l14 ? [s13, l13, f3] : [s14, l14, f4];
      if (l <= 1) continue;
      // a keeps f1 and takes `moved`; b takes f2.
      this.reattach(moved, b, a);
      this.reattach(f2, a, b);
      const d = NEAR / 2 / l;
      a.x = at.x + s.x * d;
      a.y = at.y + s.y * d;
      b.x = at.x - s.x * d;
      b.y = at.y - s.y * d;
      a.vx = b.vx = (a.vx + b.vx) / 2;
      a.vy = b.vy = (a.vy + b.vy) / 2;
      this.events.push({ type: 'flip', at });
      return true;
    }
    return false;
  }

  private ruleZip(): boolean {
    for (let i = 0; i < this.pins.length; i++) {
      const p = this.nodes[i]!;
      let most = ZIP;
      let pair: [Link, Link] | null = null;
      for (let j = 0; j < p.films.length; j++) {
        for (let k = j + 1; k < p.films.length; k++) {
          const f = p.films[j]!;
          const g = p.films[k]!;
          if (Math.min(lengthOf(f), lengthOf(g)) < TINY) continue;
          const s = pull(p, other(f, p), other(g, p));
          if (s > most) {
            most = s;
            pair = [f, g];
          }
        }
      }
      if (!pair) continue;
      const [f, g] = pair;
      const lf = lengthOf(f);
      const lg = lengthOf(g);
      const a = other(f, p);
      const b = other(g, p);
      const d = Math.min(NEAR, 0.3 * Math.min(lf, lg)) / most;
      const n = this.addNode(
        p.x + d * ((a.x - p.x) / lf + (b.x - p.x) / lg),
        p.y + d * ((a.y - p.y) / lf + (b.y - p.y) / lg),
        -1,
      );
      this.reattach(f, p, n);
      this.reattach(g, p, n);
      this.addFilm(p, n);
      this.events.push({ type: 'zip', at: { x: p.x, y: p.y } });
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------ the graph

  /** The same films between the same nodes, with the same ids. */
  private copy(): SoapNet {
    const twin = new SoapNet(this.pins, this.thorns);
    twin.nodes.length = 0;
    const at = new Map<number, Node>();
    for (const n of this.nodes) {
      twin.nextNode = n.id;
      at.set(n.id, twin.addNode(n.x, n.y, n.pin));
    }
    for (const f of this.films) {
      twin.nextFilm = f.id;
      twin.addFilm(at.get(f.a)!, at.get(f.b)!);
    }
    twin.nextNode = this.nextNode;
    twin.nextFilm = this.nextFilm;
    return twin;
  }

  private addNode(x: number, y: number, pin: number): Node {
    const n: Node = { id: this.nextNode++, pin, x, y, vx: 0, vy: 0, films: [], diag: 0, rx: 0, ry: 0, up: null, upW: 0, mark: 0 };
    this.nodes.push(n);
    this.dirty = true;
    return n;
  }

  private removeNode(n: Node): void {
    this.nodes.splice(this.nodes.indexOf(n), 1);
    this.dirty = true;
  }

  private addFilm(na: Node, nb: Node): Link {
    const f: Link = { id: this.nextFilm++, a: na.id, b: nb.id, na, nb };
    this.films.push(f);
    na.films.push(f);
    nb.films.push(f);
    this.dirty = true;
    return f;
  }

  private removeFilm(f: Link): void {
    this.films.splice(this.films.indexOf(f), 1);
    f.na.films.splice(f.na.films.indexOf(f), 1);
    f.nb.films.splice(f.nb.films.indexOf(f), 1);
    this.dirty = true;
  }

  private reattach(f: Link, from: Node, to: Node): void {
    from.films.splice(from.films.indexOf(f), 1);
    to.films.push(f);
    if (f.na === from) {
      f.na = to;
      f.a = to.id;
    } else {
      f.nb = to;
      f.b = to.id;
    }
    this.dirty = true;
  }

  /** The film with whatever continues it through junctions that hold two films only: one film to the eye. */
  private chain(f: Link): Link[] {
    const out = [f];
    for (const side of [f.na, f.nb]) {
      let n = side;
      let last = f;
      while (isFree(n) && n.films.length === 2) {
        last = n.films[0] === last ? n.films[1]! : n.films[0]!;
        out.push(last);
        n = other(last, n);
      }
    }
    return out;
  }

  private chainEnds(chain: readonly Link[]): Node[] {
    const ends: Node[] = [];
    for (const f of chain) for (const n of [f.na, f.nb]) if (!isFree(n) || n.films.length !== 2) ends.push(n);
    return ends;
  }

  private burst(chain: readonly Link[], cause: PopCause): void {
    const [a, b] = this.chainEnds(chain) as [Node, Node];
    this.events.push({ type: 'pop', cause, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });
    const ends = new Set<Node>();
    for (const f of chain) {
      ends.add(f.na);
      ends.add(f.nb);
      this.removeFilm(f);
    }
    for (const n of ends) if (isFree(n) && n.films.length === 0) this.removeNode(n);
  }

  /** The films between two nodes, or null if they are in different pieces. */
  private path(from: Node, to: Node): Link[] | null {
    const mark = ++this.stamp;
    from.mark = mark;
    const stack: { n: Node; via: Link | null; back: number }[] = [{ n: from, via: null, back: -1 }];
    for (let i = 0; i < stack.length; i++) {
      const { n } = stack[i]!;
      if (n === to) {
        const out: Link[] = [];
        for (let s = stack[i]!; s.via; s = stack[s.back]!) out.push(s.via);
        return out;
      }
      for (const f of n.films) {
        const o = other(f, n);
        if (o.mark === mark) continue;
        o.mark = mark;
        stack.push({ n: o, via: f, back: i });
      }
    }
    return null;
  }
}
