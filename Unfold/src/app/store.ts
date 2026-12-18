// The one store (architecture 4): the solid, its cuts, the fold target and the sheet options.
// Everything drawn is derived from it.
import { type AppState, type Cuts, type FaceTree, type Paper, type Rng, type SheetStyle, type Solid, type SolidId } from '../contracts';
import { buildTree, canCut, classicCuts, cutsNeeded, flattenNet, getSolid, overlappingFaces, randomCuts } from '../core';

export interface Derived {
  readonly solid: Solid;
  /** Cuts that open this solid. */
  readonly needed: number;
  /** The tree of the net, or null while the solid is held shut. */
  readonly tree: FaceTree | null;
  /** Faces that lie over another in the flat net. */
  readonly overlapping: ReadonlySet<number>;
  /**
   * Joined edges that may not be cut now, because a piece would fall off. Empty before the first
   * cut, and empty once the cuts make a net: then every joined edge is a fold.
   */
  readonly blocked: ReadonlySet<number>;
}

export type TapResult = 'cut' | 'rejoined' | 'refused';

export interface Store {
  get(): AppState;
  derived(): Derived;
  subscribe(listener: () => void): () => void;
  setSolid(id: SolidId): void;
  /** Cut a joined edge if that is allowed, or rejoin a cut one. */
  tapEdge(edgeId: number): TapResult;
  classic(): void;
  shuffle(): void;
  reset(): void;
  setFold(fold: number): void;
  setPaper(paper: Paper): void;
  setStyle(style: SheetStyle): void;
  /** Replace the solid and cuts together (from an address). */
  load(solidId: SolidId, cuts: Cuts): void;
}

const NONE: ReadonlySet<number> = new Set();

export function createStore(initial: AppState, rng: Rng): Store {
  let state = initial;
  let derivedFor: { solidId: SolidId; cuts: Cuts } | null = null;
  let derived: Derived | null = null;
  const listeners = new Set<() => void>();

  const compute = (): Derived => {
    if (derived && derivedFor && derivedFor.solidId === state.solidId && derivedFor.cuts === state.cuts) return derived;
    const solid = getSolid(state.solidId);
    const tree = buildTree(solid, state.cuts);
    const overlapping = tree ? overlappingFaces(flattenNet(solid, tree)) : NONE;
    let blocked = NONE;
    if (tree === null && state.cuts.size > 0) {
      const found = new Set<number>();
      for (const edge of solid.edges) if (!state.cuts.has(edge.id) && !canCut(solid, state.cuts, edge.id)) found.add(edge.id);
      blocked = found;
    }
    derived = { solid, needed: cutsNeeded(solid), tree, overlapping, blocked };
    derivedFor = { solidId: state.solidId, cuts: state.cuts };
    return derived;
  };

  const set = (next: AppState): void => {
    state = next;
    for (const listener of [...listeners]) listener();
  };

  /** New cuts: the fold opens when they make a net and closes when they stop making one. */
  const setCuts = (solidId: SolidId, cuts: Cuts): void => {
    const solid = getSolid(solidId);
    const open = buildTree(solid, cuts) !== null;
    set({ ...state, solidId, cuts, fold: open ? 1 : 0 });
  };

  return {
    get: () => state,
    derived: compute,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setSolid(id) {
      if (id !== state.solidId) setCuts(id, new Set());
    },
    tapEdge(edgeId) {
      const solid = getSolid(state.solidId);
      if (state.cuts.has(edgeId)) {
        const cuts = new Set(state.cuts);
        cuts.delete(edgeId);
        setCuts(state.solidId, cuts);
        return 'rejoined';
      }
      if (!canCut(solid, state.cuts, edgeId)) return 'refused';
      const cuts = new Set(state.cuts);
      cuts.add(edgeId);
      setCuts(state.solidId, cuts);
      return 'cut';
    },
    classic() {
      setCuts(state.solidId, classicCuts(getSolid(state.solidId)));
    },
    shuffle() {
      setCuts(state.solidId, randomCuts(getSolid(state.solidId), rng));
    },
    reset() {
      if (state.cuts.size > 0) setCuts(state.solidId, new Set());
    },
    setFold(fold) {
      if (compute().tree === null) return;
      const clamped = Math.max(0, Math.min(1, fold));
      if (clamped !== state.fold) set({ ...state, fold: clamped });
    },
    setPaper(paper) {
      if (paper !== state.paper) set({ ...state, paper });
    },
    setStyle(style) {
      if (style !== state.style) set({ ...state, style });
    },
    load(solidId, cuts) {
      setCuts(solidId, new Set(cuts));
    },
  };
}
