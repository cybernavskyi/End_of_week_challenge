// Unfolding (architecture 3): each face turns about the hinge it shares with its parent, and its
// transform is its parent's transform times that turn. At fold 1 every face is in the root's plane.
import { type FaceTree, type FlatNet, type Mat4, type Solid, type Vec2, type Vec3 } from '../contracts';
import { faceCentre } from './solids';
import { IDENTITY, cross, dot, multiply, normalize, rotationAbout, sub, transformPoint } from './vec';

/** How much later the deepest hinges start than the first ones, as a share of the whole fold. */
export const DEFAULT_STAGGER = 0.4;

const smooth = (x: number): number => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/**
 * How far one hinge has opened, 0 to 1, when the whole fold is at `fold`. Hinges next to the root
 * start first and the deepest start last; all are closed at 0 and all are flat at 1.
 */
export function hingeProgress(fold: number, depth: number, maxDepth: number, stagger = DEFAULT_STAGGER): number {
  if (fold <= 0) return 0;
  if (fold >= 1) return 1;
  const s = Math.max(0, Math.min(0.9, stagger)); // at 1 nothing would be left to open in
  const late = maxDepth > 1 ? (s * (depth - 1)) / (maxDepth - 1) : 0;
  return smooth((fold - late) / (1 - s));
}

/**
 * The transform of every face at `fold` (0 closed, 1 flat), in the closed solid's coordinates.
 * The root face does not move.
 */
export function foldTransforms(solid: Solid, tree: FaceTree, fold: number, stagger = DEFAULT_STAGGER): Mat4[] {
  const out = new Array<Mat4>(solid.faces.length).fill(IDENTITY);
  for (const f of tree.order) {
    const parent = tree.parent[f]!;
    if (parent < 0) continue;
    const e = tree.hinge[f]!;
    const edge = solid.edges[e]!;
    const progress = hingeProgress(fold, tree.depth[f]!, tree.maxDepth, stagger);
    // turning the child's normal onto its parent's lays the child flat beside the parent
    const axis = normalize(cross(solid.normals[f]!, solid.normals[parent]!));
    const angle = (Math.PI - solid.dihedral[e]!) * progress;
    const turn = rotationAbout(solid.vertices[edge.a]!, axis, angle);
    out[f] = multiply(out[parent]!, turn);
  }
  return out;
}

/** The net laid flat, in the root face's plane, seen from outside the solid. */
export function flattenNet(solid: Solid, tree: FaceTree): FlatNet {
  const transforms = foldTransforms(solid, tree, 1);
  const root = tree.root;
  const origin = faceCentre(solid, root);
  const rootFace = solid.faces[root]!;
  const u = normalize(sub(solid.vertices[rootFace[1]!]!, solid.vertices[rootFace[0]!]!));
  const w = cross(solid.normals[root]!, u);
  const polygons: Vec2[][] = solid.faces.map((face, f) =>
    face.map((v) => {
      const p: Vec3 = sub(transformPoint(transforms[f]!, solid.vertices[v]!), origin);
      return [dot(p, u), dot(p, w)] as const;
    }),
  );
  return { tree, polygons };
}

/** True when two convex polygons share some area. Touching along an edge or at a corner is not overlap. */
export function polygonsOverlap(p: readonly Vec2[], q: readonly Vec2[], eps = 1e-6): boolean {
  for (const poly of [p, q]) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      const nx = b[1] - a[1];
      const ny = a[0] - b[0];
      let minP = Infinity;
      let maxP = -Infinity;
      for (const v of p) {
        const s = v[0] * nx + v[1] * ny;
        if (s < minP) minP = s;
        if (s > maxP) maxP = s;
      }
      let minQ = Infinity;
      let maxQ = -Infinity;
      for (const v of q) {
        const s = v[0] * nx + v[1] * ny;
        if (s < minQ) minQ = s;
        if (s > maxQ) maxQ = s;
      }
      const scaleN = Math.hypot(nx, ny) || 1;
      if (maxP <= minQ + eps * scaleN || maxQ <= minP + eps * scaleN) return false;
    }
  }
  return true;
}

/** Every pair of faces of the flat net that lie over each other. */
export function findOverlaps(net: FlatNet): [number, number][] {
  const n = net.polygons.length;
  const centres: Vec2[] = [];
  const radii: number[] = [];
  for (const poly of net.polygons) {
    let cx = 0;
    let cy = 0;
    for (const v of poly) {
      cx += v[0];
      cy += v[1];
    }
    cx /= poly.length;
    cy /= poly.length;
    let r = 0;
    for (const v of poly) r = Math.max(r, Math.hypot(v[0] - cx, v[1] - cy));
    centres.push([cx, cy]);
    radii.push(r);
  }
  const pairs: [number, number][] = [];
  for (let f = 0; f < n; f++) {
    for (let g = f + 1; g < n; g++) {
      const d = Math.hypot(centres[f]![0] - centres[g]![0], centres[f]![1] - centres[g]![1]);
      if (d >= radii[f]! + radii[g]!) continue;
      if (polygonsOverlap(net.polygons[f]!, net.polygons[g]!)) pairs.push([f, g]);
    }
  }
  return pairs;
}

/** The faces that take part in any overlap. */
export function overlappingFaces(net: FlatNet): Set<number> {
  const faces = new Set<number>();
  for (const [f, g] of findOverlaps(net)) {
    faces.add(f);
    faces.add(g);
  }
  return faces;
}
