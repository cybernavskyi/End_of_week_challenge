// The nine solids, built from their corners alone: the faces are the supporting planes of the
// convex hull (architecture 3). Edge length 1, centred on the origin.
import { SOLID_IDS, type Edge, type Solid, type SolidFamily, type SolidId, type Vec3 } from '../contracts';
import { cross, distance, dot, length, normalize, scale, sub } from './vec';

const PHI = (1 + Math.sqrt(5)) / 2;

/** Every choice of sign for the non-zero coordinates. */
function signs(v: Vec3): Vec3[] {
  let out: number[][] = [[]];
  for (const c of v) {
    const next: number[][] = [];
    for (const partial of out) {
      next.push([...partial, c]);
      if (c !== 0) next.push([...partial, -c]);
    }
    out = next;
  }
  return out.map((p) => [p[0]!, p[1]!, p[2]!] as const);
}

/** The three cyclic orders of the coordinates, each with every choice of sign. */
function cyclic(v: Vec3): Vec3[] {
  const [a, b, c] = v;
  return [...signs([a, b, c]), ...signs([c, a, b]), ...signs([b, c, a])];
}

function unique(points: Vec3[]): Vec3[] {
  const seen = new Set<string>();
  const out: Vec3[] = [];
  for (const p of points) {
    const key = p.map((c) => Math.round(c * 1e6)).join(',');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

interface Recipe {
  readonly name: string;
  readonly family: SolidFamily;
  readonly corners: () => Vec3[];
}

const RECIPES: Readonly<Record<SolidId, Recipe>> = {
  tetrahedron: {
    name: 'Tetrahedron',
    family: 'Platonic',
    corners: () => [
      [1, 1, 1],
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
    ],
  },
  cube: { name: 'Cube', family: 'Platonic', corners: () => signs([1, 1, 1]) },
  octahedron: { name: 'Octahedron', family: 'Platonic', corners: () => cyclic([1, 0, 0]) },
  dodecahedron: {
    name: 'Dodecahedron',
    family: 'Platonic',
    corners: () => [...signs([1, 1, 1]), ...cyclic([0, 1 / PHI, PHI])],
  },
  icosahedron: { name: 'Icosahedron', family: 'Platonic', corners: () => cyclic([0, 1, PHI]) },
  cuboctahedron: { name: 'Cuboctahedron', family: 'Archimedean', corners: () => cyclic([1, 1, 0]) },
  icosidodecahedron: {
    name: 'Icosidodecahedron',
    family: 'Archimedean',
    corners: () => [...cyclic([0, 0, PHI]), ...cyclic([0.5, PHI / 2, (PHI * PHI) / 2])],
  },
  'truncated-icosahedron': {
    name: 'Truncated icosahedron',
    family: 'Archimedean',
    corners: () => [...cyclic([0, 1, 3 * PHI]), ...cyclic([1, 2 + PHI, 2 * PHI]), ...cyclic([PHI, 2, 2 * PHI + 1])],
  },
  rhombicuboctahedron: {
    name: 'Rhombicuboctahedron',
    family: 'Archimedean',
    corners: () => cyclic([1, 1, 1 + Math.SQRT2]),
  },
};

/** The faces of the convex hull of `verts` (centred on the origin), each counter-clockwise from outside. */
function hullFaces(verts: readonly Vec3[]): { faces: number[][]; normals: Vec3[] } {
  const n = verts.length;
  const eps = 1e-7;
  const seen = new Set<string>();
  const faces: number[][] = [];
  const normals: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const raw = cross(sub(verts[j]!, verts[i]!), sub(verts[k]!, verts[i]!));
        if (length(raw) < 1e-9) continue;
        let normal = normalize(raw);
        let d = dot(normal, verts[i]!);
        let above = 0;
        let below = 0;
        const on: number[] = [];
        for (let m = 0; m < n && !(above > 0 && below > 0); m++) {
          const s = dot(normal, verts[m]!) - d;
          if (s > eps) above++;
          else if (s < -eps) below++;
          else on.push(m);
        }
        if (above > 0 && below > 0) continue;
        const key = on.join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        if (d < 0) {
          normal = scale(normal, -1);
          d = -d;
        }
        // order the corners by angle about the face's centre, counter-clockwise from outside
        let centre: Vec3 = [0, 0, 0];
        for (const m of on) centre = [centre[0] + verts[m]![0], centre[1] + verts[m]![1], centre[2] + verts[m]![2]];
        centre = scale(centre, 1 / on.length);
        const u = normalize(sub(verts[on[0]!]!, centre));
        const w = cross(normal, u);
        const angle = (m: number): number => {
          const p = sub(verts[m]!, centre);
          return Math.atan2(dot(p, w), dot(p, u));
        };
        const ordered = [...on].sort((a, b) => angle(a) - angle(b));
        // start each face at its lowest corner index, so the order does not depend on the search
        const start = ordered.indexOf(Math.min(...ordered));
        faces.push([...ordered.slice(start), ...ordered.slice(0, start)]);
        normals.push(normal);
      }
    }
  }
  return { faces, normals };
}

function build(id: SolidId): Solid {
  const recipe = RECIPES[id];
  let corners = unique(recipe.corners());
  // scale so the shortest distance between corners, which is the edge, is 1
  let shortest = Infinity;
  for (let i = 0; i < corners.length; i++) {
    for (let j = i + 1; j < corners.length; j++) shortest = Math.min(shortest, distance(corners[i]!, corners[j]!));
  }
  corners = corners.map((c) => scale(c, 1 / shortest));

  const hull = hullFaces(corners);
  // biggest faces first, then by their lowest corner: a stable, readable order
  const index = hull.faces.map((_, i) => i);
  index.sort((a, b) => hull.faces[b]!.length - hull.faces[a]!.length || hull.faces[a]![0]! - hull.faces[b]![0]! || a - b);
  const faces = index.map((i) => hull.faces[i]!);
  const normals = index.map((i) => hull.normals[i]!);

  const edges: Edge[] = [];
  const byKey = new Map<string, number>();
  const faceEdges: number[][] = faces.map(() => []);
  const partial: { a: number; b: number; f0: number; f1: number }[] = [];
  faces.forEach((face, f) => {
    face.forEach((corner, i) => {
      const next = face[(i + 1) % face.length]!;
      const a = Math.min(corner, next);
      const b = Math.max(corner, next);
      const key = `${a},${b}`;
      let e = byKey.get(key);
      if (e === undefined) {
        e = partial.length;
        byKey.set(key, e);
        partial.push({ a, b, f0: f, f1: -1 });
      } else {
        partial[e]!.f1 = f;
      }
      faceEdges[f]!.push(e);
    });
  });
  partial.forEach((p, id2) => {
    if (p.f1 < 0) throw new Error(`${id}: edge ${p.a}-${p.b} has one face`);
    edges.push({ id: id2, a: p.a, b: p.b, f0: p.f0, f1: p.f1 });
  });
  const dihedral = edges.map((e) => Math.PI - Math.acos(Math.max(-1, Math.min(1, dot(normals[e.f0]!, normals[e.f1]!)))));

  return { id, name: recipe.name, family: recipe.family, vertices: corners, faces, normals, edges, faceEdges, dihedral };
}

const cache = new Map<SolidId, Solid>();

export function getSolid(id: SolidId): Solid {
  let solid = cache.get(id);
  if (!solid) {
    solid = build(id);
    cache.set(id, solid);
  }
  return solid;
}

export function isSolidId(value: string): value is SolidId {
  return (SOLID_IDS as readonly string[]).includes(value);
}

/** Name and family of every solid, without building any of them. */
export const SOLID_LIST: readonly { readonly id: SolidId; readonly name: string; readonly family: SolidFamily }[] = SOLID_IDS.map(
  (id) => ({ id, name: RECIPES[id].name, family: RECIPES[id].family }),
);

/** The centre of a face. */
export function faceCentre(solid: Solid, f: number): Vec3 {
  let c: Vec3 = [0, 0, 0];
  const face = solid.faces[f]!;
  for (const v of face) {
    const p = solid.vertices[v]!;
    c = [c[0] + p[0], c[1] + p[1], c[2] + p[2]];
  }
  return scale(c, 1 / face.length);
}
