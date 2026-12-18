// Boots the page: the store, the address, the view, the sheet and the controls.
import './styles.css';
import { decodeAddress, encodeAddress } from './app/address';
import { mountGallery } from './app/gallery';
import { createStore } from './app/store';
import { mountUi } from './app/ui';
import { type AppState, type Paper, type Sheet, type View } from './contracts';
import { seededRng } from './core';
import { buildSheet, printSheet, saveSvg } from './print';
import { createView } from './view';

/** Letter where it is the usual paper, A4 everywhere else. */
function usualPaper(): Paper {
  const region = (navigator.language.split('-')[1] ?? '').toUpperCase();
  return ['US', 'CA', 'MX', 'PH', 'CL', 'CO'].includes(region) ? 'letter' : 'a4';
}

const fromAddress = decodeAddress(location.hash);
const initial: AppState = {
  solidId: fromAddress?.solidId ?? 'cube',
  cuts: new Set(),
  fold: 0,
  paper: usualPaper(),
  style: 'plain',
};
const store = createStore(initial, seededRng((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0));
if (fromAddress && fromAddress.cuts.size > 0) store.load(fromAddress.solidId, fromAddress.cuts);

const canvas = document.getElementById('view') as HTMLCanvasElement;
let view: View | null = null;
try {
  view = createView(canvas);
} catch {
  document.getElementById('nogl')!.hidden = false;
  canvas.hidden = true;
}

const currentSheet = (): Sheet | null => {
  const state = store.get();
  return buildSheet(store.derived().solid, state.cuts, { paper: state.paper, style: state.style });
};
const ui = mountUi(store, { build: currentSheet, print: printSheet, save: saveSvg });
mountGallery(document.getElementById('gallery')!, store);

const draw = (): void => {
  const state = store.get();
  const d = store.derived();
  view?.setState({ solid: d.solid, cuts: state.cuts, tree: d.tree, fold: state.fold, overlapping: d.overlapping });
  const address = encodeAddress(state.solidId, state.cuts);
  if (location.hash !== address) history.replaceState(null, '', address);
};
store.subscribe(draw);
draw();

view?.onEdgeTap((edgeId) => {
  const result = store.tapEdge(edgeId);
  if (result === 'refused') view?.flashEdge(edgeId);
  ui.tapped(result);
});

window.addEventListener('hashchange', () => {
  const next = decodeAddress(location.hash);
  if (!next) return;
  const state = store.get();
  const same = next.solidId === state.solidId && next.cuts.size === state.cuts.size && [...next.cuts].every((e) => state.cuts.has(e));
  if (!same) store.load(next.solidId, next.cuts);
});

// the canvas changes size with the window and, on a phone, with the status line under it
if (view) new ResizeObserver(() => view?.resize()).observe(canvas);

// For the smoke test only: what the page thinks is going on.
declare global {
  interface Window {
    __unfold?: {
      state(): { solidId: string; cuts: number[]; fold: number; isNet: boolean; needed: number; overlapping: number; paper: string; style: string };
      edge(edgeId: number): readonly [number, number] | null;
      drawnFold(): number;
      frames(): number;
      sheet(): Sheet | null;
      webgl: boolean;
    };
  }
}
window.__unfold = {
  state: () => {
    const state = store.get();
    const d = store.derived();
    return {
      solidId: state.solidId,
      cuts: [...state.cuts].sort((a, b) => a - b),
      fold: state.fold,
      isNet: d.tree !== null,
      needed: d.needed,
      overlapping: d.overlapping.size,
      paper: state.paper,
      style: state.style,
    };
  },
  edge: (edgeId) => view?.edgeScreenPosition(edgeId) ?? null,
  drawnFold: () => view?.currentFold() ?? 0,
  frames: () => view?.frameCount() ?? 0,
  sheet: currentSheet,
  webgl: view !== null,
};
