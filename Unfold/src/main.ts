// Boots the page: the store, the address, the view, the sheet and the controls.
import './styles.css';
import { decodeAddress, encodeAddress } from './app/address';
import { mountGallery } from './app/gallery';
import { mountHint } from './app/hint';
import { mountKeys } from './app/keys';
import { createPerformer } from './app/perform';
import { createSound } from './app/sound';
import { type Store, createStore } from './app/store';
import { mountUi } from './app/ui';
import { type AppState, type Paper, type Sheet, type View } from './contracts';
import { canCut, classicCuts, randomCuts, seededRng } from './core';
import { PRINT_HOST_ID, buildSheet, printSheet, readySheet, saveSvg } from './print';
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
const rng = seededRng((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
const store = createStore(initial, rng);

// Classic, Shuffle and the gallery cut the solid one edge after another (plans/T09-scissors.md):
// the controls get a store whose ready-made nets go through the performer.
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const performer = createPerformer(store, () => reducedMotion.matches);
const staged: Store = {
  ...store,
  classic: () => performer.play(store.get().solidId, classicCuts(store.derived().solid)),
  shuffle: () => performer.play(store.get().solidId, randomCuts(store.derived().solid, rng)),
  load: (solidId, cuts) => performer.play(solidId, cuts),
};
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
const plainUi = mountUi(staged, { build: currentSheet, print: printSheet, save: saveSvg });

// Sound follows the store, so a cut sounds the same from a tap, a key or the gallery.
const sound = createSound();
const ui: typeof plainUi = {
  say: plainUi.say,
  tapped(result) {
    if (result === 'refused') sound.refused();
    plainUi.tapped(result);
  },
};
{
  let before = store.get();
  let wasOpen = store.derived().tree !== null;
  store.subscribe(() => {
    const now = store.get();
    const open = store.derived().tree !== null;
    if (now.solidId === before.solidId && now.cuts !== before.cuts) {
      if (now.cuts.size === before.cuts.size + 1) sound.cut(now.cuts.size / store.derived().needed);
      else if (now.cuts.size === before.cuts.size - 1) sound.rejoin();
    }
    if (open !== wasOpen) {
      if (open) sound.opened();
      else if (now.solidId === before.solidId) sound.closed();
    }
    before = now;
    wasOpen = open;
  });
  const SPEAKER = 'M4 9v6h4l5 4V5L8 9H4z';
  const mute = document.getElementById('mute') as HTMLButtonElement;
  const show = (): void => {
    const off = sound.muted();
    mute.setAttribute('aria-pressed', String(!off));
    mute.title = off ? 'Sound is off' : 'Sound is on';
    mute.querySelector('path')!.setAttribute('d', off ? `${SPEAKER} M17 9l5 6 M22 9l-5 6` : `${SPEAKER} M16.5 9a4 4 0 0 1 0 6 M19 6.5a8 8 0 0 1 0 11`);
  };
  mute.addEventListener('click', () => {
    sound.setMuted(!sound.muted());
    show();
    plainUi.say(sound.muted() ? 'Sound off.' : 'Sound on.', 'plain');
  });
  show();
}
mountGallery(document.getElementById('gallery')!, staged);

// The address follows the state a moment later, so a burst of changes is one write: Safari
// refuses more than 100 writes in 10 seconds, and throws.
let addressTimer = 0;
const writeAddress = (): void => {
  const state = store.get();
  const address = encodeAddress(state.solidId, state.cuts);
  if (location.hash === address) return;
  try {
    history.replaceState(null, '', address);
  } catch {
    // refused: the next change tries again
  }
};

// The joined edges that may not be cut now, so the view can dim them. None once the cuts make a
// net: then every joined edge is a fold, and the folds keep their colour.
let blockedFor: { solidId: string; cuts: ReadonlySet<number> } | null = null;
let blocked: ReadonlySet<number> = new Set();
const blockedEdges = (): ReadonlySet<number> => {
  const state = store.get();
  if (blockedFor && blockedFor.solidId === state.solidId && blockedFor.cuts === state.cuts) return blocked;
  const d = store.derived();
  const next = new Set<number>();
  if (d.tree === null && state.cuts.size > 0) {
    for (const edge of d.solid.edges) if (!state.cuts.has(edge.id) && !canCut(d.solid, state.cuts, edge.id)) next.add(edge.id);
  }
  blocked = next;
  blockedFor = { solidId: state.solidId, cuts: state.cuts };
  return blocked;
};

const draw = (): void => {
  const state = store.get();
  const d = store.derived();
  view?.setState({ solid: d.solid, cuts: state.cuts, tree: d.tree, fold: state.fold, overlapping: d.overlapping, blocked: blockedEdges() });
  window.clearTimeout(addressTimer);
  addressTimer = window.setTimeout(writeAddress, 150);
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

if (view) {
  mountKeys(canvas, view, store, ui);
  mountHint(canvas, view, store);
}

// The browser's own Print (Ctrl+P, the menu, Share on a phone) prints the sheet too, when there is one.
window.addEventListener('beforeprint', () => {
  if (document.getElementById(PRINT_HOST_ID)) return;
  const sheet = currentSheet();
  if (sheet) readySheet(sheet);
});

// For the smoke test only: what the page thinks is going on.
declare global {
  interface Window {
    __unfold?: {
      state(): { solidId: string; cuts: number[]; fold: number; isNet: boolean; needed: number; overlapping: number; paper: string; style: string };
      edge(edgeId: number): readonly [number, number] | null;
      drawnFold(): number;
      /** True while a ready-made net is still being cut. */
      busy(): boolean;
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
  busy: () => performer.busy(),
  frames: () => view?.frameCount() ?? 0,
  sheet: currentSheet,
  webgl: view !== null,
};
