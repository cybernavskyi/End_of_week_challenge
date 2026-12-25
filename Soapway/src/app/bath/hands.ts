// Pointer and keyboard on the tray of the Bath. With the soap, a drag draws and a tap bursts, as in the game; with pins and
// thorns, a tap puts one down or takes it away and a drag moves it. The soap itself is changed by the host only.
import { type Anchor, type NetEvent, type Vec2, type ViewApi, type ViewFrame } from '../../contracts';
import { hitsThorn, nearestT, segDist } from '../../core/geom';
import { type Soap } from './soap';
import { type Tool } from './text';
import { inside, roomAt } from './tray';

export type Thing = { kind: 'pin' | 'thorn'; at: number };

export interface HandsHost {
  soap(): Soap;
  tool(): Tool;
  grabbed(): void;
  draw(from: Anchor, to: Anchor): void;
  pop(film: number): void;
  thornInWay(): void;
  add(kind: Thing['kind'], p: Vec2): void;
  remove(what: Thing): void;
  /** something is being moved by hand */
  moving(): void;
  /** it was put down on the tray */
  placed(what: Thing): void;
  say(what: Anchor | { kind: Thing['kind'] | 'water'; x: number; y: number } | 'started' | 'dropped' | 'heldPin' | 'heldThorn'): void;
  leave(): void;
}

const TAP_PX = 8;
const TOUCH_PX = 26;
const TOUCH_UNITS = 0.45;
/** a pin or thorn pulled this far out is let go beside the tray */
const OFF = 5.5;
const REACH = 7;
/** longest inner step while a pin moves, seconds, and how fast it comes to the finger */
const STEP = 1 / 240;
const CHASE = 45;
const TOP_SPEED = 28;
const KEY_STEP = 0.4;

export class Hands {
  drag: ViewFrame['drag'] = null;
  hover: Anchor | null = null;
  /** films that would burst if the drag ended now */
  doomed: readonly number[] = [];
  /** the keyboard's place on the water */
  mark: Vec2 | null = null;
  /** what is held would be taken off the tray if it were let go now */
  off = false;

  private pointer = -1;
  private mouse = false;
  private client: Vec2 = { x: 0, y: 0 };
  private start: Vec2 = { x: 0, y: 0 };
  private over = false;
  private moved = false;
  private keys = false;

  private from: Anchor | null = null;
  private target: Anchor | null = null;
  private cursor: Anchor | null = null;
  private held: Thing | null = null;
  private grip: Vec2 = { x: 0, y: 0 };
  private spot: Vec2 = { x: 0, y: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: ViewApi,
    private readonly host: HandsHost,
    signal: AbortSignal,
  ) {
    canvas.addEventListener('pointerdown', (e) => this.down(e), { signal });
    canvas.addEventListener('pointermove', (e) => this.move(e), { signal });
    canvas.addEventListener('pointerup', (e) => this.up(e), { signal });
    const lost = (e: PointerEvent): void => {
      if (e.pointerId === this.pointer) this.cancel();
    };
    canvas.addEventListener('pointercancel', lost, { signal });
    canvas.addEventListener('lostpointercapture', lost, { signal });
    canvas.addEventListener('pointerleave', () => (this.over = false), { signal });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    canvas.addEventListener('keydown', (e) => this.key(e), { signal });
    canvas.addEventListener('blur', () => {
      if (this.pointer < 0) this.cancel();
      this.keys = false;
      this.mark = null;
    }, { signal });
  }

  /** let go of whatever is held; a pin or thorn stays on the tray */
  cancel(): void {
    const held = this.held;
    this.from = null;
    this.target = null;
    this.drag = null;
    this.held = null;
    this.off = false;
    this.moved = false;
    this.pointer = -1;
    if (held) this.host.placed(held);
  }

  /** for another tray or another tool */
  reset(): void {
    this.held = null;
    this.cancel();
    this.cursor = null;
    this.hover = null;
    this.mark = null;
  }

  get busy(): boolean {
    return this.held !== null || this.from !== null;
  }

  private get radius(): number {
    return Math.max(TOUCH_UNITS, TOUCH_PX * this.view.unitsPerPixel);
  }
  private point(): Vec2 {
    return this.view.toBoard(this.client.x, this.client.y);
  }

  /** the pin or thorn under p that the present tool takes hold of */
  private thingAt(p: Vec2): Thing | null {
    const soap = this.host.soap();
    const tool = this.host.tool();
    let best: Thing | null = null;
    let least = this.radius;
    const look = (kind: Thing['kind'], at: number, q: Vec2, bonus: number): void => {
      const d = Math.hypot(p.x - q.x, p.y - q.y) - bonus;
      if (d < least) {
        least = d;
        best = { kind, at };
      }
    };
    if (tool === 'pins') for (const i of soap.slots) look('pin', i, soap.pin(i), 0);
    if (tool === 'thorns') soap.thorns.forEach((t, i) => look('thorn', i, t, t.r / 2));
    return best;
  }
  private place(what: Thing): Vec2 {
    return what.kind === 'pin' ? this.host.soap().pin(what.at) : this.host.soap().thorns[what.at]!;
  }

  // ------------------------------------------------------------ every frame

  /** Moves what is held and the soap with it. */
  step(dt: number): NetEvent[] {
    const soap = this.host.soap();
    const { held } = this;
    if (!held || !(this.moved || this.keys)) return soap.net.step(dt);
    const aim = this.keys ? this.spot : { x: this.point().x + this.grip.x, y: this.point().y + this.grip.y };
    const reach = Math.max(Math.abs(aim.x), Math.abs(aim.y));
    this.off = !this.keys && reach > OFF;
    const others = soap.tray(held.kind === 'pin' ? { pin: held.at } : { thorn: held.at });
    const most = (v: number): number => Math.max(-REACH, Math.min(REACH, v));
    const goal = this.off ? { x: most(aim.x), y: most(aim.y) } : roomAt(aim, held.kind, others);
    const events: NetEvent[] = [];
    const n = Math.max(1, Math.ceil(Math.min(dt, 0.1) / STEP));
    for (let i = 0; i < n; i++) {
      const at = this.place(held);
      const [dx, dy] = goal ? [goal.x - at.x, goal.y - at.y] : [0, 0];
      const d = Math.hypot(dx, dy);
      if (d > 1e-4) {
        const go = Math.min(1 - Math.exp(-CHASE * STEP), (TOP_SPEED * STEP) / d);
        const to = { x: at.x + dx * go, y: at.y + dy * go };
        if (held.kind === 'pin') soap.movePin(held.at, to);
        else soap.moveThorn(held.at, to);
        this.host.moving();
      }
      events.push(...soap.net.step(dt / n));
    }
    return events;
  }

  /** What the frame shows of the hand; after step(). */
  update(): void {
    const soap = this.host.soap();
    const tool = this.host.tool();
    this.doomed = [];
    this.mark = this.keys && tool !== 'soap' ? this.spot : null;
    if (tool !== 'soap') {
      const on = this.held ?? (this.mouse && this.over && !this.keys ? this.thingAt(this.point()) : null);
      this.hover = on?.kind === 'pin' && !this.off ? { type: 'pin', pin: on.at, ...this.place(on) } : null;
      this.canvas.style.cursor = !this.mouse ? '' : this.held ? 'grabbing' : on ? 'grab' : this.over ? 'copy' : '';
      return;
    }
    if (this.cursor) this.cursor = this.follow(this.cursor);
    if (this.from) {
      this.from = this.follow(this.from);
      if (!this.from) return this.cancel();
    }
    const pulling = this.from !== null && (this.moved || this.keys);
    const point = this.keys ? this.cursor : this.point();
    const under = this.keys ? this.cursor : this.over || pulling ? soap.net.anchorAt(this.point(), this.radius) : null;
    if (!pulling || !this.from || !point) {
      this.drag = null;
      this.target = null;
      this.hover = this.keys || this.mouse || this.from ? (this.from ?? under) : null;
      this.canvas.style.cursor = this.mouse && under ? (under.type === 'pin' ? 'grab' : 'pointer') : '';
      return;
    }
    const from = this.from;
    this.target = under && !this.same(from, under) ? under : null;
    const end = this.target ? soap.net.aim(from, this.target) : null;
    const to = end ?? point;
    const state = hitsThorn(from, to, soap.thorns) ? 'bad' : !this.target ? 'loose' : soap.net.closesRing(from, this.target) ? 'ring' : 'ok';
    if (state === 'ring' && this.target) this.doomed = soap.net.doomed(from, this.target);
    this.drag = { from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, state };
    this.hover = end;
    this.canvas.style.cursor = this.mouse ? 'grabbing' : '';
  }

  /** The soap moves under an anchor: go with the film, or take what is there now. */
  private follow(a: Anchor): Anchor | null {
    const soap = this.host.soap();
    if (a.type === 'pin') return { ...a, ...soap.pin(a.pin) };
    const ends = soap.ends(a.film);
    if (!ends) return soap.net.anchorAt(a, this.radius);
    const [p, q] = ends;
    return { ...a, x: p.x + (q.x - p.x) * a.t, y: p.y + (q.y - p.y) * a.t };
  }

  /** one thing, or already the two ends of one film */
  private same(a: Anchor, b: Anchor): boolean {
    if (a.type === 'pin' && b.type === 'pin' && a.pin === b.pin) return true;
    if (a.type === 'film' && b.type === 'film') return a.film === b.film;
    const { films, nodes } = this.host.soap().net.snapshot;
    const pinOf = (id: number): number => nodes.find((n) => n.id === id)?.pin ?? -1;
    return films.some((f) => {
      const holds = (x: Anchor): boolean => (x.type === 'film' ? x.film === f.id : pinOf(f.a) === x.pin || pinOf(f.b) === x.pin);
      return holds(a) && holds(b);
    });
  }

  private finish(): void {
    this.update();
    const { from, target } = this;
    this.cancel();
    if (!from || !target) return;
    const soap = this.host.soap();
    if (hitsThorn(from, soap.net.aim(from, target), soap.thorns)) this.host.thornInWay();
    else this.host.draw(from, target);
  }

  // ------------------------------------------------------------ pointer

  private down(e: PointerEvent): void {
    if (this.pointer >= 0 || e.button !== 0) return;
    if (this.keys) this.cancel();
    this.keys = false;
    this.mouse = e.pointerType === 'mouse';
    this.client = this.start = { x: e.clientX, y: e.clientY };
    this.over = true;
    this.moved = false;
    this.pointer = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // the pointer is already gone
    }
    const p = this.point();
    if (this.host.tool() === 'soap') this.from = this.host.soap().net.anchorAt(p, this.radius);
    else {
      this.held = this.thingAt(p);
      if (this.held) {
        const at = this.place(this.held);
        this.grip = { x: at.x - p.x, y: at.y - p.y };
      }
    }
    if (this.busy) this.host.grabbed();
  }

  private move(e: PointerEvent): void {
    if (this.pointer >= 0 && e.pointerId !== this.pointer) return;
    this.mouse = e.pointerType === 'mouse';
    if (this.mouse && this.keys && !this.busy && (e.movementX || e.movementY)) this.keys = false;
    this.over = true;
    this.client = { x: e.clientX, y: e.clientY };
    if (this.pointer >= 0 && Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) > TAP_PX) this.moved = true;
  }

  private up(e: PointerEvent): void {
    if (e.pointerId !== this.pointer) return;
    this.client = { x: e.clientX, y: e.clientY };
    const { held, moved } = this;
    const tool = this.host.tool();
    const p = this.point();
    if (tool === 'soap') {
      if (moved) this.finish();
      else {
        const film = this.filmAt(p);
        if (film !== null) this.host.pop(film);
      }
    } else if (held) {
      const aim = { x: p.x + this.grip.x, y: p.y + this.grip.y };
      if (!moved || Math.max(Math.abs(aim.x), Math.abs(aim.y)) > OFF) {
        this.held = null;
        this.host.remove(held);
      }
    } else if (!moved && Math.max(Math.abs(p.x), Math.abs(p.y)) < OFF) {
      this.host.add(tool === 'pins' ? 'pin' : 'thorn', p);
    }
    this.cancel();
    if (!this.mouse) this.over = false;
  }

  /** the film a tap means; right at a pin it means none */
  private filmAt(p: Vec2): number | null {
    const soap = this.host.soap();
    const close = soap.net.anchorAt(p, this.radius * 0.45);
    if (close) return close.type === 'film' ? close.film : null;
    let best: number | null = null;
    let least = this.radius;
    for (const f of soap.net.snapshot.films) {
      const [a, b] = soap.ends(f.id)!;
      const d = segDist(p, a, b);
      if (d < least) {
        least = d;
        best = f.id;
      }
    }
    return best;
  }

  // ------------------------------------------------------------ keyboard

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] as [number, number] | undefined;
    if (!dir && !['Enter', ' ', 'Backspace', 'Delete', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      if (!this.busy) return this.host.leave();
      this.cancel();
      return this.host.say('dropped');
    }
    if (this.pointer >= 0) return;
    const fresh = !this.keys;
    this.keys = true;
    if (this.host.tool() === 'soap') this.soapKey(e.key, dir);
    else this.thingKey(e.key, dir && !fresh ? dir : undefined, e.shiftKey ? 0.1 : KEY_STEP);
  }

  private soapKey(key: string, dir: [number, number] | undefined): void {
    const soap = this.host.soap();
    if (!this.cursor) {
      const first = soap.slots[0];
      if (first === undefined) return;
      this.cursor = { type: 'pin', pin: first, ...soap.pin(first) };
      if (dir) return this.host.say(this.cursor);
    }
    if (dir) {
      this.cursor = this.next(this.cursor, dir);
      this.host.say(this.cursor);
    } else if (key === 'Backspace' || key === 'Delete') {
      if (this.cursor.type === 'film') this.host.pop(this.cursor.film);
    } else if (!this.from) {
      this.from = this.cursor;
      this.host.grabbed();
      this.host.say('started');
    } else this.finish();
  }

  private next(here: Anchor, [dx, dy]: [number, number]): Anchor {
    const soap = this.host.soap();
    const all: Anchor[] = soap.slots.map((pin) => ({ type: 'pin', pin, ...soap.pin(pin) }));
    for (const f of soap.net.snapshot.films) {
      const [a, b] = soap.ends(f.id)!;
      const t = nearestT({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, a, b);
      all.push({ type: 'film', film: f.id, t, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
    let best = here;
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

  private thingKey(key: string, dir: [number, number] | undefined, by: number): void {
    if (dir) {
      this.spot = inside({ x: this.spot.x + dir[0] * by, y: this.spot.y + dir[1] * by });
      if (!this.held) this.tell();
      return;
    }
    if (key.startsWith('Arrow')) return this.tell();
    const under = this.thingAt(this.spot);
    if (key === 'Backspace' || key === 'Delete') {
      const what = this.held ?? under;
      this.held = null;
      if (what) this.host.remove(what);
    } else if (this.held) {
      this.cancel();
      this.host.say('dropped');
    } else if (under) {
      this.held = under;
      this.spot = { ...this.place(under) };
      this.host.grabbed();
      this.host.say(under.kind === 'pin' ? 'heldPin' : 'heldThorn');
    } else this.host.add(this.host.tool() === 'pins' ? 'pin' : 'thorn', this.spot);
  }

  private tell(): void {
    const under = this.thingAt(this.spot);
    this.host.say({ kind: under?.kind ?? 'water', x: this.spot.x, y: this.spot.y });
  }
}
