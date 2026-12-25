// The title screen's little show: a net draws itself film by film, the gold best net appears, and a new board drops in.
import { type Anchor, type Board, type NetEvent, type SoapNetApi, type Vec2, type ViewApi, type ViewFrame } from '../contracts';
import { SoapNet } from '../core/net';
import { getBoard } from './boards';

const ease = (t: number): number => t * t * (3 - 2 * t);

export class Demo {
  net: SoapNetApi | null = null;
  drag: ViewFrame['drag'] = null;
  ghost = 0;
  board: Board | null = null;
  private clock = 0;
  private from: Anchor | null = null;
  private to: Anchor | null = null;
  private live = false;
  private round = Math.floor(Math.random() * 900);

  constructor(private readonly view: ViewApi) {}

  start(): void {
    this.live = true;
    void this.deal();
  }

  stop(): void {
    this.live = false;
    this.board = null;
    this.net = null;
    this.drag = null;
    this.from = null;
  }

  private async deal(): Promise<void> {
    const seed = 100 + this.round++;
    const board = await getBoard({ seed, kind: 'plain', pins: 5 + (seed % 3), thorns: 0, pearls: 0, minGap: 0.02 });
    if (!this.live) return;
    this.board = board;
    this.net = new SoapNet(board.pins, board.thorns);
    this.ghost = 0;
    this.clock = -1.4;
    this.from = null;
    this.view.setBoard(board);
  }

  private pick(net: SoapNetApi, board: Board): boolean {
    const wet = new Set<number>();
    for (const f of net.snapshot.films) for (const n of net.snapshot.nodes) if (n.pin >= 0 && (n.id === f.a || n.id === f.b)) wet.add(n.pin);
    if (wet.size === 0) wet.add(0);
    let least = Infinity;
    let pair: [Vec2 & { id: number }, Vec2 & { id: number }] | null = null;
    for (const a of board.pins) {
      if (!wet.has(a.id)) continue;
      for (const b of board.pins) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (!wet.has(b.id) && d < least) {
          least = d;
          pair = [a, b];
        }
      }
    }
    if (!pair) return false;
    this.from = { type: 'pin', pin: pair[0].id, x: pair[0].x, y: pair[0].y };
    this.to = { type: 'pin', pin: pair[1].id, x: pair[1].x, y: pair[1].y };
    return true;
  }

  /** returns what happened to the soap, for the effects */
  step(dt: number): NetEvent[] {
    const { net, board } = this;
    if (!net || !board) return [];
    this.clock += dt;
    const events = net.step(dt);
    if (this.from && this.to) {
      const t = Math.min(1, this.clock / 0.8);
      const k = ease(t);
      const { from, to } = this;
      this.drag = { from, to: { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }, state: t > 0.9 ? 'ok' : 'loose' };
      if (t >= 1) {
        net.draw(from, to);
        this.view.burst('join', to);
        this.from = this.to = this.drag = null;
        this.clock = 0;
      }
    } else if (!net.connected) {
      if (this.clock > 0.45) {
        this.clock = 0;
        this.pick(net, board);
      }
    } else {
      this.ghost = Math.max(0, Math.min(1, (this.clock - 1.8) / 1.2));
      if (this.clock > 7) {
        this.clock = -1e9;
        void this.deal();
      }
    }
    return events;
  }
}
