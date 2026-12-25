// Dev page for the picture alone, with a fixed net. Query: theme, drag=loose|ok|ring|bad, ghost, hover=pin|film, mark,
// lonely, doomed=<film ids>, title, reduced, move, water=0|1|2, finger (the drag ends on a pin that will hold it), top/right/bottom/left insets. window.demo drives it from a script.
import { type Board, type Burst, type NetSnapshot, type Pin, type ThemeId, type Vec2, type ViewFrame } from '../src/contracts';
import { createView } from '../src/view/scene';

const q = new URLSearchParams(location.search);
const num = (k: string) => Number(q.get(k) ?? 0);
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;

const P = (id: number, x: number, y: number, kind: Pin['kind'] = 'pin'): Pin => ({ id, x, y, kind });
const pins = [
  P(0, -4.2, 3.6), P(1, -0.4, 4.3), P(2, 4.1, 3.2), P(3, -4.4, -0.8), P(4, -2.6, -4.1), P(5, 1.8, -4.2), P(6, 4.4, -1.6),
  P(7, 0.6, 1.1, 'pearl'), P(8, 1.2, -1.9),
];
const J: Vec2[] = [{ x: -1.6, y: 2.9 }, { x: -3.2, y: -1.7 }, { x: 2.7, y: -2.6 }];
const board: Board = {
  spec: { seed: 3, kind: 'boss', pins: 8, thorns: 2, pearls: 1, minGap: 0.02 },
  pins, thorns: [{ x: -1.1, y: -0.9, r: 0.75 }, { x: 3.0, y: 0.8, r: 0.6 }],
  best: {
    length: 24, junctions: 2,
    nodes: [...pins.filter((p) => p.kind === 'pin'), { x: -0.7, y: 3.3 }, { x: 1.6, y: -2.6 }],
    edges: [[0, 8], [1, 8], [8, 2], [0, 3], [3, 4], [4, 9], [9, 5], [9, 7], [5, 6]],
  },
  gap: 0.03,
};
const nodes = [...pins.map((p) => ({ id: p.id, pin: p.id, x: p.x, y: p.y })), ...J.map((j, i) => ({ id: 100 + i, pin: -1, ...j }))];
const film = (id: number, a: number, b: number) => ({ id, a, b });
const net: NetSnapshot = {
  nodes,
  films: [
    film(1, 0, 100), film(2, 1, 100), film(3, 100, 7), film(4, 3, 101), film(5, 4, 101), film(6, 101, 0),
    film(7, 5, 102), film(8, 6, 102), film(9, 102, 8), film(10, 7, 2), film(11, 4, 5),
  ],
};
const empty: NetSnapshot = { nodes: pins.map((p) => ({ id: p.id, pin: p.id, x: p.x, y: p.y })), films: [] };

const view = createView(canvas);
view.setInsets({ top: num('top'), right: num('right'), bottom: num('bottom'), left: num('left') });
view.setTheme((q.get('theme') ?? 'lagoon') as ThemeId);
view.setWater(num('water'));
view.setReducedMotion(q.has('reduced'));
view.setBoard(q.has('title') ? null : board);

const state = q.get('drag') as NonNullable<ViewFrame['drag']>['state'] | null;
const hover = q.get('hover');
const frame: ViewFrame = {
  net: q.has('title') || q.has('empty') ? empty : net,
  drag: state ? { from: { x: 4.1, y: 3.2 }, to: state === 'bad' ? { x: 0.9, y: -1.4 } : { x: 4.2, y: -1.2 }, state } : null,
  hover: hover === 'pin' ? { type: 'pin', pin: 1, x: -0.4, y: 4.3 } : hover === 'film' ? { type: 'film', film: 10, t: 0.5, x: 2.35, y: 2.15 } : null,
  ghost: q.has('ghost') ? { net: board.best, amount: 1 } : null,
  mark: q.has('mark') ? { x: -0.7, y: 0.9 } : null,
  doomed: q.has('doomed') ? q.get('doomed')!.split(',').map(Number) : [],
  lonely: q.has('lonely') ? [1, 5, 6] : [],
};

if (q.has('finger')) {
  // two films already hold at pin 2; a third is brought to it from pin 6
  frame.net = { nodes, films: [...net.films, film(12, 1, 2)] };
  frame.drag = { from: { x: 4.4, y: -1.6 }, to: { x: 4.1, y: 3.2 }, state: state ?? 'ok' };
  frame.hover = { type: 'pin', pin: 2, x: 4.1, y: 3.2 };
}

const demo = {
  view, frame, board,
  /** CPU milliseconds of the last render call, and of the frames so far */
  cpu: 0, gaps: [] as number[],
  burst: (kind: Burst, a: Vec2, b?: Vec2) => view.burst(kind, a, b),
  stop: false,
};
declare global { interface Window { demo: typeof demo } }
window.demo = demo;

canvas.addEventListener('pointermove', (e) => {
  if (e.buttons && frame.drag) frame.drag.to = view.toBoard(e.clientX, e.clientY);
});
window.addEventListener('resize', () => view.resize());
let before = performance.now(), t = 0;
const jx = nodes[9]!.x;
function tick(now: number): void {
  if (demo.stop) return;
  const dt = (now - before) / 1000;
  before = now;
  t += dt;
  if (q.has('move')) nodes[9]!.x = jx + 0.7 * Math.sin(t * 7);
  const s = performance.now();
  view.render(frame, dt);
  demo.cpu = demo.cpu * 0.95 + (performance.now() - s) * 0.05;
  demo.gaps.push(dt * 1000);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
