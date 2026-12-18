// The shared types and the interfaces between modules (architecture 4). Frozen once the builders
// start: a change after that is a contract change recorded in plans/T00-foundation.md.

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
/** A 4 x 4 transform, column-major, 16 numbers: the layout of three.js `Matrix4.elements`. */
export type Mat4 = readonly number[];

export const SOLID_IDS = [
  'tetrahedron',
  'cube',
  'octahedron',
  'dodecahedron',
  'icosahedron',
  'cuboctahedron',
  'icosidodecahedron',
  'truncated-icosahedron',
  'rhombicuboctahedron',
] as const;
export type SolidId = (typeof SOLID_IDS)[number];

export type SolidFamily = 'Platonic' | 'Archimedean';

/** An edge of a solid: between corners `a` < `b`, shared by faces `f0` < `f1`. */
export interface Edge {
  readonly id: number;
  readonly a: number;
  readonly b: number;
  readonly f0: number;
  readonly f1: number;
}

/** A convex polyhedron with edge length 1, centred on the origin. */
export interface Solid {
  readonly id: SolidId;
  readonly name: string;
  readonly family: SolidFamily;
  readonly vertices: readonly Vec3[];
  /** Corner indices of each face, counter-clockwise seen from outside. */
  readonly faces: readonly (readonly number[])[];
  /** Outward unit normal of each face. */
  readonly normals: readonly Vec3[];
  readonly edges: readonly Edge[];
  /** `faceEdges[f][i]` is the edge from corner `faces[f][i]` to corner `faces[f][i + 1]`. */
  readonly faceEdges: readonly (readonly number[])[];
  /** Interior dihedral angle at each edge, in radians. */
  readonly dihedral: readonly number[];
}

/** The edges that have been cut, by edge id. */
export type Cuts = ReadonlySet<number>;

/** The joined edges of a net, as a tree of faces hanging from a root face. */
export interface FaceTree {
  readonly root: number;
  /** Parent face of each face; -1 for the root. */
  readonly parent: readonly number[];
  /** The edge each face shares with its parent; -1 for the root. */
  readonly hinge: readonly number[];
  /** Hinges between each face and the root; 0 for the root. */
  readonly depth: readonly number[];
  /** Every face, parents before children. */
  readonly order: readonly number[];
  readonly maxDepth: number;
}

/** A net laid flat: each face as a polygon in the root face's plane, in edge lengths. */
export interface FlatNet {
  readonly tree: FaceTree;
  /** `polygons[f][i]` is where corner `faces[f][i]` of face `f` lands. Counter-clockwise, y up. */
  readonly polygons: readonly (readonly Vec2[])[];
}

/** A source of random numbers in [0, 1). */
export type Rng = () => number;

// ---- the view (src/view) ----

export interface ViewState {
  readonly solid: Solid;
  readonly cuts: Cuts;
  /** The tree of the net when the cuts make one; null while the solid is still held shut. */
  readonly tree: FaceTree | null;
  /** Where the fold should come to rest: 0 closed, 1 flat. The view eases towards it. */
  readonly fold: number;
  /** Faces that lie over another face in the flat net. */
  readonly overlapping: ReadonlySet<number>;
  /**
   * Joined edges that may not be cut now (a piece would fall off). Drawn dimmer. Empty or absent
   * when the cuts make a net.
   */
  readonly blocked?: ReadonlySet<number>;
}

export interface View {
  /** Draw this state from now on. Cheap to call often; the view animates towards it. */
  setState(state: ViewState): void;
  /** Called when the visitor taps or clicks an edge (not when they drag). */
  onEdgeTap(handler: (edgeId: number) => void): void;
  /** Flash an edge: a cut that was refused. */
  flashEdge(edgeId: number): void;
  /**
   * Where the middle of an edge is on the canvas now, in CSS pixels from the canvas's top left,
   * or null when it is off screen. For the smoke test and the first-visit hint.
   */
  edgeScreenPosition(edgeId: number): Vec2 | null;
  /**
   * Light an edge the way the pointer's hover does, until this is called again; null removes the
   * mark. The solid does not turn by itself while an edge is marked. For the keyboard and the hint.
   */
  markEdge(edgeId: number | null): void;
  /**
   * The edge whose middle is next on the canvas from the middle of `from` in that direction, or
   * `from` itself when there is none that way. With `from` null or not on the canvas: the edge in
   * view nearest the middle of the canvas. Null when no edge is on the canvas.
   */
  neighbourEdge(from: number | null, direction: 'left' | 'right' | 'up' | 'down'): number | null;
  /** The fold as drawn at this moment, 0 to 1. */
  currentFold(): number;
  /** Frames drawn so far. */
  frameCount(): number;
  /** The canvas changed size. */
  resize(): void;
  dispose(): void;
}

// ---- the sheet (src/print) ----

export type Paper = 'letter' | 'a4';
export type SheetStyle = 'plain' | 'neon';

export interface SheetOptions {
  readonly paper: Paper;
  readonly style: SheetStyle;
}

/** A net with its glue tabs, fitted to a page. */
export interface Sheet {
  /** A complete SVG document, sized in millimetres. */
  readonly svg: string;
  readonly paper: Paper;
  readonly style: SheetStyle;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly landscape: boolean;
  /** The length of one edge of the solid on paper. */
  readonly edgeMm: number;
  readonly faceCount: number;
  readonly tabCount: number;
  /** True when faces of the net lie over each other, so it cannot be cut from one sheet. */
  readonly overlaps: boolean;
}

export const PAPER_MM: Readonly<Record<Paper, { readonly w: number; readonly h: number }>> = {
  letter: { w: 215.9, h: 279.4 },
  a4: { w: 210, h: 297 },
};

// ---- the app's state (src/app) ----

export interface AppState {
  readonly solidId: SolidId;
  readonly cuts: Cuts;
  /** The fold target, 0 to 1. */
  readonly fold: number;
  readonly paper: Paper;
  readonly style: SheetStyle;
}
