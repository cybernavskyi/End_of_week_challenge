// The soap of the Bath: a SoapNet whose pins can come, go and move while the films stay.
//
// SoapNet takes its pins once, so every net here is made with all ten. Those not in use are parked far off the tray as
// optional ones, which count for nothing. A pin keeps its slot, and with it its colour, as long as it stands.
import { type Board, type Pin, type SoapNetApi, type Thorn, type Vec2 } from '../../contracts';
import { hitsThorn, nearestT, segDist } from '../../core/geom';
import { SoapNet } from '../../core/net';
import { MAX_PINS, THORN_R, type Tray } from './tray';

const parking = (slot: number): Vec2 => ({ x: 900 + slot * 20, y: 900 });
/** a film this close to a pin that is let go there catches on it */
const TOUCH = 0.17;

export class Soap {
  /** for the view, which reads only places from it */
  readonly board: Board;
  readonly net: SoapNetApi;
  /** shared with the net */
  readonly thorns: Thorn[];
  private readonly pins: Pin[];
  private readonly used: boolean[];
  /** node id of every slot */
  private readonly ids: number[];

  constructor(tray: Tray, seed: number) {
    this.used = Array.from({ length: MAX_PINS }, (_, i) => i < tray.pins.length);
    this.pins = this.used.map((on, id) => ({ ...(tray.pins[id] ?? parking(id)), id, kind: on ? 'pin' : 'pearl' }));
    this.thorns = tray.thorns.map((p) => ({ ...p, r: THORN_R }));
    this.net = new SoapNet(this.pins, this.thorns);
    this.ids = this.pins.map((p) => this.net.snapshot.nodes.find((n) => n.pin === p.id)!.id);
    this.board = {
      spec: { seed, kind: 'plain', pins: tray.pins.length, thorns: tray.thorns.length, pearls: 0, minGap: 0 },
      pins: this.pins.map((p) => ({ ...p, kind: 'pin' })),
      thorns: this.thorns,
      best: { length: 0, nodes: [], edges: [], junctions: 0 },
      gap: 0,
    };
  }

  get slots(): number[] {
    return this.used.flatMap((on, i) => (on ? [i] : []));
  }

  pin(slot: number): Vec2 {
    const { x, y } = this.pins[slot]!;
    return { x, y };
  }

  /** the tray as it is now, without one pin or thorn if asked */
  tray(but: { pin?: number; thorn?: number } = {}): Tray {
    return {
      pins: this.slots.filter((i) => i !== but.pin).map((i) => this.pin(i)),
      thorns: this.thorns.filter((_, i) => i !== but.thorn).map(({ x, y }) => ({ x, y })),
    };
  }

  // ------------------------------------------------------------ pins and thorns

  addPin(p: Vec2): number | null {
    const slot = this.used.indexOf(false);
    if (slot < 0) return null;
    this.used[slot] = true;
    this.pins[slot]!.kind = 'pin';
    this.movePin(slot, p);
    return slot;
  }

  movePin(slot: number, p: Vec2): void {
    Object.assign(this.pins[slot]!, { x: p.x, y: p.y });
    Object.assign(this.board.pins[slot]!, { x: p.x, y: p.y });
    this.net.movePin(slot, p);
  }

  /** its films burst with it */
  removePin(slot: number): void {
    const id = this.ids[slot]!;
    for (;;) {
      const film = this.net.snapshot.films.find((f) => f.a === id || f.b === id);
      if (!film || !this.net.pop(film.id)) break;
    }
    this.used[slot] = false;
    this.pins[slot]!.kind = 'pearl';
    this.movePin(slot, parking(slot));
  }

  /** a pin put down on a film that it does not hold takes hold of it */
  catchFilm(slot: number): boolean {
    const p = this.pin(slot);
    const id = this.ids[slot]!;
    for (const f of this.net.snapshot.films) {
      if (f.a === id || f.b === id) continue;
      const [a, b] = this.ends(f.id)!;
      if (segDist(p, a, b) > TOUCH) continue;
      const t = nearestT(p, a, b);
      if (this.net.draw({ type: 'pin', pin: slot, ...p }, { type: 'film', film: f.id, t, x: p.x, y: p.y }).ok) return true;
    }
    return false;
  }

  addThorn(p: Vec2): void {
    this.thorns.push({ x: p.x, y: p.y, r: THORN_R });
    this.wake();
  }

  moveThorn(i: number, p: Vec2): void {
    Object.assign(this.thorns[i]!, { x: p.x, y: p.y });
    this.wake();
  }

  removeThorn(i: number): void {
    this.thorns.splice(i, 1);
  }

  /** a net at rest does not look at the thorns; one whose pin was moved does, wherever it was moved to */
  private wake(): void {
    this.net.movePin(0, this.pin(0));
  }

  // ------------------------------------------------------------ the films

  ends(film: number): [Vec2, Vec2] | null {
    const { films, nodes } = this.net.snapshot;
    const f = films.find((x) => x.id === film);
    if (!f) return null;
    return [nodes.find((n) => n.id === f.a)!, nodes.find((n) => n.id === f.b)!];
  }

  /** the slots in use, piece by piece */
  pieces(): number[][] {
    const { films, nodes } = this.net.snapshot;
    const up = new Map(nodes.map((n) => [n.id, n.id]));
    const root = (id: number): number => {
      let r = id;
      while (up.get(r) !== r) r = up.get(r)!;
      return r;
    };
    for (const f of films) up.set(root(f.a), root(f.b));
    const out = new Map<number, number[]>();
    for (const slot of this.slots) {
      const r = root(this.ids[slot]!);
      out.set(r, [...(out.get(r) ?? []), slot]);
    }
    return [...out.values()];
  }

  /**
   * One film of the net a hasty player draws: the shortest free link between two pieces. False when there is none left.
   * `tried` counts the links drawn so far, so that one a thorn keeps bursting is given up.
   */
  hasty(tried: Map<string, number>): boolean {
    const pieces = this.pieces();
    const links: { a: number; b: number; d: number; key: string }[] = [];
    pieces.forEach((one, i) => {
      for (const b of pieces.slice(i + 1).flat()) {
        for (const a of one) {
          const [p, q] = [this.pin(a), this.pin(b)];
          const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
          if ((tried.get(key) ?? 0) < 2 && !hitsThorn(p, q, this.thorns)) links.push({ a, b, d: Math.hypot(p.x - q.x, p.y - q.y), key });
        }
      }
    });
    const best = links.sort((p, q) => p.d - q.d)[0];
    if (!best) return false;
    tried.set(best.key, (tried.get(best.key) ?? 0) + 1);
    this.net.draw({ type: 'pin', pin: best.a, ...this.pin(best.a) }, { type: 'pin', pin: best.b, ...this.pin(best.b) });
    return true;
  }
}
