// A page for the view alone: it stands in for the app, which cuts and rejoins edges through the
// core. Only for building and checking src/view; it is not part of the site.
import { SOLID_IDS, type FaceTree, type Solid, type View } from '../../src/contracts';
import { buildTree, canCut, classicCuts, flattenNet, getSolid, overlappingFaces, randomCuts, seededRng } from '../../src/core';
import { createView } from '../../src/view';

interface DevHooks {
  view: View;
  taps: number[];
  setSolid(index: number): void;
  classic(): void;
  random(): void;
  close(): void;
  setFold(fold: number): void;
  edgeCount(): number;
  cuts(): number[];
  inView(): boolean[];
}

const canvas = document.getElementById('view') as HTMLCanvasElement;
const note = document.getElementById('note') as HTMLDivElement;
const slider = document.getElementById('fold') as HTMLInputElement;
const view = createView(canvas);
const rng = seededRng(7);

let solidIndex = Number(new URLSearchParams(location.search).get('solid') ?? 1);
let solid: Solid = getSolid(SOLID_IDS[solidIndex % SOLID_IDS.length]!);
let cuts = new Set<number>();
let fold = 1;
const taps: number[] = [];

function push(): void {
  const tree: FaceTree | null = buildTree(solid, cuts);
  const overlapping = tree ? overlappingFaces(flattenNet(solid, tree)) : new Set<number>();
  view.setState({ solid, cuts, tree, fold, overlapping });
  note.textContent = `${solid.name}: ${cuts.size} cut${tree ? ', a net' : ''}${overlapping.size ? `, ${overlapping.size} faces overlap` : ''}`;
}

function setSolid(index: number): void {
  solidIndex = ((index % SOLID_IDS.length) + SOLID_IDS.length) % SOLID_IDS.length;
  solid = getSolid(SOLID_IDS[solidIndex]!);
  cuts = new Set<number>();
  push();
}

view.onEdgeTap((edgeId) => {
  taps.push(edgeId);
  const next = new Set(cuts);
  if (next.has(edgeId)) next.delete(edgeId);
  else if (canCut(solid, cuts, edgeId)) next.add(edgeId);
  else {
    view.flashEdge(edgeId);
    return;
  }
  cuts = next;
  push();
});

const on = (id: string, run: () => void): void => document.getElementById(id)!.addEventListener('click', run);
const classic = (): void => {
  cuts = classicCuts(solid);
  push();
};
const random = (): void => {
  cuts = randomCuts(solid, rng);
  push();
};
const close = (): void => {
  cuts = new Set<number>();
  push();
};
const setFold = (value: number): void => {
  fold = value;
  slider.value = String(value);
  push();
};
on('solid', () => setSolid(solidIndex + 1));
on('classic', classic);
on('random', random);
on('close', close);
on('flash', () => view.flashEdge(Math.floor(rng() * solid.edges.length)));
slider.addEventListener('input', () => setFold(Number(slider.value)));

/**
 * Which edges of the shut solid are in view, worked out from the view's own answers: a face looks
 * at the camera when the middles of its edges run clockwise on screen (y is down there).
 */
function inView(): boolean[] {
  const middles = solid.edges.map((edge) => view.edgeScreenPosition(edge.id));
  const facing = solid.faceEdges.map((edges) => {
    let area = 0;
    for (let i = 0; i < edges.length; i++) {
      const p = middles[edges[i]!];
      const q = middles[edges[(i + 1) % edges.length]!];
      if (!p || !q) return false;
      area += p[0] * q[1] - q[0] * p[1];
    }
    return area < 0;
  });
  return solid.edges.map((edge) => facing[edge.f0]! || facing[edge.f1]!);
}

const hooks: DevHooks = {
  view,
  taps,
  setSolid,
  classic,
  random,
  close,
  setFold,
  edgeCount: () => solid.edges.length,
  cuts: () => [...cuts],
  inView,
};
(window as unknown as { dev: DevHooks }).dev = hooks;
push();
