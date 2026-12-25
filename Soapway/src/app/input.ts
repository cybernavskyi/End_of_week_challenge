// Pointer and keyboard on the tray. Drag draws a film, a tap bursts one; everything that follows is the host's.
import { type Anchor, type Board, type SoapNetApi, type Vec2, type ViewApi, type ViewFrame } from '../contracts';
import { hitsThorn } from '../core/geom';

export interface InputHost {
  /** null while the tray is not to be touched */
  play(): { net: SoapNetApi; board: Board } | null;
  canPop(): boolean;
  grabbed(): void;
  draw(from: Anchor, to: Anchor): void;
  pop(film: number, at: Vec2): void;
  refuse(why: 'pop' | 'ring' | 'thorn', at: Vec2): void;
  set(): void;
  /** what the keyboard is on, for a screen reader */
  say(what: Anchor | 'started' | 'cancelled'): void;
}

const TAP_PX = 8;
const TOUCH_PX = 26;
const TOUCH_UNITS = 0.45;

/** one and the same thing, or already the two ends of one film: nothing to draw between them */
function joined(net: SoapNetApi, a: Anchor, b: Anchor): boolean {
  if (a.type === 'pin' && b.type === 'pin' && a.pin === b.pin) return true;
  if (a.type === 'film' && b.type === 'film') return a.film === b.film;
  const pinOf = (id: number): number => net.snapshot.nodes.find((n) => n.id === id)?.pin ?? -1;
  return net.snapshot.films.some((f) => {
    const holds = (x: Anchor): boolean => (x.type === 'film' ? x.film === f.id : pinOf(f.a) === x.pin || pinOf(f.b) === x.pin);
    return holds(a) && holds(b);
  });
}

export class Input {
  drag: ViewFrame['drag'] = null;
  hover: Anchor | null = null;
  /** films that would burst if the drag ended now */
  doomed: readonly number[] = [];
  /** where the mouse is, in CSS pixels, while a click there would burst a film */
  tapAt: Vec2 | null = null;
  /** what the dragged film would end on */
  target: Anchor | null = null;

  private pointer = -1;
  private mouse = false;
  private from: Anchor | null = null;
  private start: Vec2 = { x: 0, y: 0 };
  private client: Vec2 = { x: 0, y: 0 };
  private inside = false;
  private moved = false;
  private keys = false;
  private cursor: Anchor | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: ViewApi,
    private readonly host: InputHost,
  ) {
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.lost);
    canvas.addEventListener('lostpointercapture', this.lost);
    canvas.addEventListener('pointerleave', () => (this.inside = false));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('keydown', this.key);
    window.addEventListener('blur', () => this.cancel());
    canvas.addEventListener('blur', () => {
      this.keys = false;
      if (this.pointer < 0) this.cancel();
    });
  }

  /** drop whatever is held; for a new board or an opened dialog */
  cancel(): void {
    this.from = null;
    this.drag = null;
    this.doomed = [];
    this.tapAt = null;
    this.target = null;
    this.moved = false;
    this.pointer = -1;
  }

  reset(): void {
    this.cancel();
    this.cursor = null;
    this.hover = null;
  }

  private get radius(): number {
    return Math.max(TOUCH_UNITS, TOUCH_PX * this.view.unitsPerPixel);
  }

  /** The soap moves under a held anchor: follow the film, or take hold of what is there now. */
  private follow(net: SoapNetApi, a: Anchor): Anchor | null {
    if (a.type === 'pin') return a;
    const film = net.snapshot.films.find((f) => f.id === a.film);
    if (!film) return net.anchorAt(a, this.radius);
    const p = net.snapshot.nodes.find((n) => n.id === film.a)!;
    const q = net.snapshot.nodes.find((n) => n.id === film.b)!;
    return { ...a, x: p.x + (q.x - p.x) * a.t, y: p.y + (q.y - p.y) * a.t };
  }

  /** once per frame, before drawing */
  update(): void {
    const play = this.host.play();
    if (!play) {
      if (this.from || this.hover) this.reset();
      return;
    }
    const { net, board } = play;
    if (this.cursor) this.cursor = this.follow(net, this.cursor);
    if (this.from) {
      this.from = this.follow(net, this.from);
      if (!this.from) return this.cancel();
    }
    const held = this.from !== null && (this.moved || this.keys);
    const point = this.keys ? this.cursor : this.view.toBoard(this.client.x, this.client.y);
    const under = this.keys ? this.cursor : point && (this.inside || held) ? net.anchorAt(point, this.radius) : null;
    this.doomed = [];
    this.tapAt = !this.from && this.mouse && !this.keys && this.inside && point && this.tapped(net, point)?.type === 'film' ? this.client : null;
    if (!held || !this.from || !point) {
      this.drag = null;
      this.target = null;
      this.hover = this.keys || this.mouse || this.from ? (this.from ?? under) : null;
      this.canvas.style.cursor = this.mouse && under ? (under.type === 'pin' ? 'grab' : 'pointer') : '';
      return;
    }
    const from = this.from;
    this.target = !under || joined(net, from, under) ? null : under;
    // a film pulled across another film or a pin stops there: show where it will really end
    const aimed = this.target ? net.aim(from, this.target) : null;
    const to = aimed ?? point;
    let state: 'loose' | 'ok' | 'ring' | 'bad' = 'loose';
    if (hitsThorn(from, to, board.thorns)) state = 'bad';
    else if (this.target) state = net.closesRing(from, this.target) ? (this.host.canPop() ? 'ring' : 'bad') : 'ok';
    if (state === 'ring') this.doomed = net.doomed(from, this.target!);
    this.drag = { from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, state };
    this.hover = aimed;
    this.canvas.style.cursor = this.mouse ? 'grabbing' : '';
  }

  private finish(): void {
    const play = this.host.play();
    this.update();
    const { from, target } = this;
    this.cancel();
    if (!play || !from || !target) return;
    const end = play.net.aim(from, target);
    if (hitsThorn(from, end, play.board.thorns)) this.host.refuse('thorn', end);
    else if (play.net.closesRing(from, target) && !this.host.canPop()) this.host.refuse('ring', end);
    else this.host.draw(from, target);
  }

  /** A finger near a pin but plainly on a film means the film: only a close pin wins a tap. */
  private tapped(net: SoapNetApi, p: Vec2): Anchor | null {
    const close = net.anchorAt(p, this.radius * 0.45);
    if (close) return close;
    let best: Anchor | null = null;
    let least = this.radius;
    for (const f of net.snapshot.films) {
      const a = net.snapshot.nodes.find((n) => n.id === f.a)!;
      const b = net.snapshot.nodes.find((n) => n.id === f.b)!;
      const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1e-9;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l));
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < least) {
        least = d;
        best = { type: 'film', film: f.id, t, x, y };
      }
    }
    return best;
  }

  private down = (e: PointerEvent): void => {
    this.keys = false;
    this.mouse = e.pointerType === 'mouse';
    if (this.pointer >= 0 || e.button !== 0) return;
    const play = this.host.play();
    if (!play) return;
    this.client = { x: e.clientX, y: e.clientY };
    this.start = this.client;
    this.inside = true;
    this.moved = false;
    this.pointer = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // the pointer is already gone
    }
    this.from = play.net.anchorAt(this.view.toBoard(e.clientX, e.clientY), this.radius);
    if (this.from) this.host.grabbed();
  };

  private move = (e: PointerEvent): void => {
    if (this.pointer >= 0 && e.pointerId !== this.pointer) return;
    // the button came up where the page could not see it
    if (this.pointer >= 0 && e.buttons === 0) this.cancel();
    this.mouse = e.pointerType === 'mouse';
    if (this.mouse && (e.movementX || e.movementY)) this.keys = false;
    this.inside = true;
    this.client = { x: e.clientX, y: e.clientY };
    if (this.pointer >= 0 && Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) > TAP_PX) this.moved = true;
  };

  private up = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointer) return;
    this.client = { x: e.clientX, y: e.clientY };
    const play = this.host.play();
    if (this.moved) this.finish();
    else if (play) {
      const at = this.tapped(play.net, this.view.toBoard(e.clientX, e.clientY));
      this.cancel();
      if (at?.type === 'film') this.burst(at);
    }
    this.cancel();
    if (!this.mouse) this.inside = false;
  };

  private lost = (e: PointerEvent): void => {
    if (e.pointerId === this.pointer) this.cancel();
  };

  private burst(at: Anchor & { type: 'film' }): void {
    if (this.host.canPop()) this.host.pop(at.film, at);
    else this.host.refuse('pop', at);
  }

  private key = (e: KeyboardEvent): void => {
    const play = this.host.play();
    if (!play || e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    const known = dir || ['Enter', ' ', 'Backspace', 'Delete', 'Escape'].includes(e.key) || e.code === 'KeyS';
    if (!known) return;
    if (e.key === 'Escape' && !this.from) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'KeyS') return this.host.set();
    if (this.pointer >= 0) {
      if (e.key === 'Escape') this.cancel();
      return;
    }
    this.keys = true;
    if (!this.cursor) {
      const p = play.board.pins[0]!;
      this.cursor = { type: 'pin', pin: p.id, x: p.x, y: p.y };
      if (dir) return this.host.say(this.cursor);
    }
    if (dir) {
      const found = this.nextAnchor(play, dir[0]!, dir[1]!);
      if (found) {
        this.cursor = found;
        this.host.say(found);
      }
    } else if (e.key === 'Escape') {
      this.cancel();
      this.host.say('cancelled');
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      if (this.cursor.type === 'film') this.burst(this.cursor);
    } else if (!this.from) {
      this.from = this.cursor;
      this.host.grabbed();
      this.host.say('started');
    } else {
      this.finish();
    }
  };

  private nextAnchor({ net, board }: { net: SoapNetApi; board: Board }, dx: number, dy: number): Anchor | null {
    const here = this.cursor!;
    const all: Anchor[] = board.pins.map((p) => ({ type: 'pin', pin: p.id, x: p.x, y: p.y }));
    for (const f of net.snapshot.films) {
      const a = net.snapshot.nodes.find((n) => n.id === f.a)!;
      const b = net.snapshot.nodes.find((n) => n.id === f.b)!;
      all.push({ type: 'film', film: f.id, t: 0.5, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
    let best: Anchor | null = null;
    let least = Infinity;
    for (const a of all) {
      const along = (a.x - here.x) * dx + (a.y - here.y) * dy;
      const across = Math.abs((a.x - here.x) * dy - (a.y - here.y) * dx);
      if (along < 0.05 || across > along * 2.5) continue;
      const score = along + across * 1.6;
      if (score < least) {
        least = score;
        best = a;
      }
    }
    return best;
  }
}
