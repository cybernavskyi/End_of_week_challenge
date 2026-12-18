// The nine solids against their textbook numbers: counts, Euler, regular faces, winding,
// the edge tables, the face census and the dihedral angles.
import { describe, expect, it } from 'vitest';
import { SOLID_IDS, type Solid, type SolidId, type Vec3 } from '../../../src/contracts';
import { SOLID_LIST, faceCentre, getSolid, isSolidId, vec } from '../../../src/core';
import { DEG } from './helpers';

const PHI = (1 + Math.sqrt(5)) / 2;

interface Known {
  /** corners, edges, faces */
  readonly counts: readonly [number, number, number];
  /** how many faces of each size */
  readonly census: Readonly<Record<number, number>>;
  /** edges meeting at every corner */
  readonly degree: number;
  readonly family: 'Platonic' | 'Archimedean';
  readonly circumradius: number;
  /** per pair of face sizes "small-large": how many edges, the angle in radians, the angle in degrees to 3 places */
  readonly edges: Readonly<Record<string, readonly [number, number, number]>>;
}

const A_ICOSA = Math.acos(-Math.sqrt(5) / 3);
const A_ICOSIDODECA = Math.acos(-Math.sqrt((5 + 2 * Math.sqrt(5)) / 15));

const KNOWN: Readonly<Record<SolidId, Known>> = {
  tetrahedron: {
    counts: [4, 6, 4],
    census: { 3: 4 },
    degree: 3,
    family: 'Platonic',
    circumradius: Math.sqrt(6) / 4,
    edges: { '3-3': [6, Math.acos(1 / 3), 70.529] },
  },
  cube: {
    counts: [8, 12, 6],
    census: { 4: 6 },
    degree: 3,
    family: 'Platonic',
    circumradius: Math.sqrt(3) / 2,
    edges: { '4-4': [12, Math.PI / 2, 90] },
  },
  octahedron: {
    counts: [6, 12, 8],
    census: { 3: 8 },
    degree: 4,
    family: 'Platonic',
    circumradius: Math.SQRT2 / 2,
    edges: { '3-3': [12, Math.acos(-1 / 3), 109.471] },
  },
  dodecahedron: {
    counts: [20, 30, 12],
    census: { 5: 12 },
    degree: 3,
    family: 'Platonic',
    circumradius: (Math.sqrt(3) * PHI) / 2,
    edges: { '5-5': [30, Math.acos(-1 / Math.sqrt(5)), 116.565] },
  },
  icosahedron: {
    counts: [12, 30, 20],
    census: { 3: 20 },
    degree: 5,
    family: 'Platonic',
    circumradius: Math.sin((2 * Math.PI) / 5),
    edges: { '3-3': [30, A_ICOSA, 138.19] },
  },
  cuboctahedron: {
    counts: [12, 24, 14],
    census: { 3: 8, 4: 6 },
    degree: 4,
    family: 'Archimedean',
    circumradius: 1,
    edges: { '3-4': [24, Math.acos(-1 / Math.sqrt(3)), 125.264] },
  },
  icosidodecahedron: {
    counts: [30, 60, 32],
    census: { 3: 20, 5: 12 },
    degree: 4,
    family: 'Archimedean',
    circumradius: PHI,
    edges: { '3-5': [60, A_ICOSIDODECA, 142.623] },
  },
  'truncated-icosahedron': {
    counts: [60, 90, 32],
    census: { 5: 12, 6: 20 },
    degree: 3,
    family: 'Archimedean',
    circumradius: Math.sqrt(10 + 9 * PHI) / 2,
    edges: { '6-6': [30, A_ICOSA, 138.19], '5-6': [60, A_ICOSIDODECA, 142.623] },
  },
  rhombicuboctahedron: {
    counts: [24, 48, 26],
    census: { 3: 8, 4: 18 },
    degree: 4,
    family: 'Archimedean',
    circumradius: Math.sqrt(5 + 2 * Math.SQRT2) / 2,
    edges: { '4-4': [24, (3 * Math.PI) / 4, 135], '3-4': [24, Math.acos(-Math.sqrt(2 / 3)), 144.736] },
  },
};

const corner = (solid: Solid, f: number, i: number): Vec3 => {
  const face = solid.faces[f]!;
  return solid.vertices[face[((i % face.length) + face.length) % face.length]!]!;
};

describe('the list of solids', () => {
  it('has the nine ids of the contract, each with a name and a family', () => {
    expect(SOLID_LIST.map((s) => s.id)).toEqual([...SOLID_IDS]);
    expect(SOLID_IDS).toHaveLength(9);
    for (const entry of SOLID_LIST) {
      const solid = getSolid(entry.id);
      expect(solid.id).toBe(entry.id);
      expect(solid.name).toBe(entry.name);
      expect(solid.name.length).toBeGreaterThan(0);
      expect(solid.family).toBe(KNOWN[entry.id].family);
      expect(entry.family).toBe(KNOWN[entry.id].family);
    }
  });

  it('knows a solid id from another string', () => {
    for (const id of SOLID_IDS) expect(isSolidId(id)).toBe(true);
    for (const bad of ['', 'Cube', 'sphere', 'cube ', 'toString', '__proto__']) expect(isSolidId(bad)).toBe(false);
  });

  it('builds each solid once', () => {
    for (const id of SOLID_IDS) expect(getSolid(id)).toBe(getSolid(id));
  });
});

for (const id of SOLID_IDS) {
  describe(`solid: ${id}`, () => {
    const solid = getSolid(id);
    const known = KNOWN[id];
    const [V, E, F] = known.counts;

    it('has the right corners, edges and faces, and obeys Euler', () => {
      expect(solid.vertices).toHaveLength(V);
      expect(solid.edges).toHaveLength(E);
      expect(solid.faces).toHaveLength(F);
      expect(solid.normals).toHaveLength(F);
      expect(solid.faceEdges).toHaveLength(F);
      expect(solid.dihedral).toHaveLength(E);
      expect(solid.vertices.length - solid.edges.length + solid.faces.length).toBe(2);
      let sides = 0;
      for (const face of solid.faces) sides += face.length;
      expect(sides).toBe(2 * E);
    });

    it('has the right census of faces, biggest first', () => {
      const census: Record<number, number> = {};
      for (const face of solid.faces) census[face.length] = (census[face.length] ?? 0) + 1;
      expect(census).toEqual(known.census);
      for (let f = 1; f < solid.faces.length; f++) {
        expect(solid.faces[f]!.length).toBeLessThanOrEqual(solid.faces[f - 1]!.length);
      }
    });

    it('is centred on the origin with every corner on one sphere of the known radius', () => {
      let sum: Vec3 = [0, 0, 0];
      let worst = 0;
      for (const v of solid.vertices) {
        sum = vec.add(sum, v);
        worst = Math.max(worst, Math.abs(vec.length(v) - known.circumradius));
      }
      expect(vec.length(sum)).toBeLessThan(1e-9);
      expect(worst).toBeLessThan(1e-9);
    });

    it('has no two corners in the same place and the same number of edges at each', () => {
      let nearest = Infinity;
      for (let i = 0; i < V; i++) {
        for (let j = i + 1; j < V; j++) nearest = Math.min(nearest, vec.distance(solid.vertices[i]!, solid.vertices[j]!));
      }
      expect(nearest).toBeCloseTo(1, 9);
      const degree = new Array<number>(V).fill(0);
      for (const e of solid.edges) {
        degree[e.a] = degree[e.a]! + 1;
        degree[e.b] = degree[e.b]! + 1;
      }
      expect(new Set(degree)).toEqual(new Set([known.degree]));
    });

    it('has every edge of length 1', () => {
      let worst = 0;
      for (const e of solid.edges) worst = Math.max(worst, Math.abs(vec.distance(solid.vertices[e.a]!, solid.vertices[e.b]!) - 1));
      expect(worst).toBeLessThan(1e-9);
    });

    it('has planar, regular, convex faces', () => {
      let offPlane = 0;
      let sideError = 0;
      let angleError = 0;
      let radiusError = 0;
      for (let f = 0; f < F; f++) {
        const face = solid.faces[f]!;
        const n = face.length;
        expect(new Set(face).size).toBe(n);
        const normal = solid.normals[f]!;
        const centre = faceCentre(solid, f);
        const d = vec.dot(normal, centre);
        const interior = ((n - 2) * Math.PI) / n;
        const circum = 1 / (2 * Math.sin(Math.PI / n));
        for (let i = 0; i < n; i++) {
          const p = corner(solid, f, i);
          const q = corner(solid, f, i + 1);
          const prev = corner(solid, f, i - 1);
          offPlane = Math.max(offPlane, Math.abs(vec.dot(normal, p) - d));
          sideError = Math.max(sideError, Math.abs(vec.distance(p, q) - 1));
          radiusError = Math.max(radiusError, Math.abs(vec.distance(p, centre) - circum));
          const angle = Math.acos(vec.dot(vec.normalize(vec.sub(prev, p)), vec.normalize(vec.sub(q, p))));
          angleError = Math.max(angleError, Math.abs(angle - interior));
          // convex and counter-clockwise: every turn is to the left about the outward normal
          const turn = vec.dot(vec.cross(vec.sub(p, prev), vec.sub(q, p)), normal);
          expect(turn).toBeGreaterThan(0.1);
        }
      }
      expect(offPlane).toBeLessThan(1e-9);
      expect(sideError).toBeLessThan(1e-9);
      expect(radiusError).toBeLessThan(1e-9);
      expect(angleError).toBeLessThan(1e-9);
    });

    it('lists each face counter-clockwise from outside, with a unit outward normal', () => {
      for (let f = 0; f < F; f++) {
        const face = solid.faces[f]!;
        const normal = solid.normals[f]!;
        expect(vec.length(normal)).toBeCloseTo(1, 12);
        // Newell's normal of the listed order, by the right-hand rule
        let newell: Vec3 = [0, 0, 0];
        for (let i = 0; i < face.length; i++) newell = vec.add(newell, vec.cross(corner(solid, f, i), corner(solid, f, i + 1)));
        const right = vec.normalize(newell);
        expect(vec.distance(right, normal)).toBeLessThan(1e-9);
        // away from the origin, and along the face's own centre (the faces are regular)
        const centre = faceCentre(solid, f);
        expect(vec.dot(normal, centre)).toBeGreaterThan(0.1);
        expect(vec.distance(vec.normalize(centre), normal)).toBeLessThan(1e-9);
      }
    });

    it('is convex: no corner lies outside any face', () => {
      let worst = -Infinity;
      for (let f = 0; f < F; f++) {
        const d = vec.dot(solid.normals[f]!, faceCentre(solid, f));
        for (const v of solid.vertices) worst = Math.max(worst, vec.dot(solid.normals[f]!, v) - d);
      }
      expect(worst).toBeLessThan(1e-9);
    });

    it('starts each face at its lowest corner', () => {
      for (const face of solid.faces) expect(face[0]).toBe(Math.min(...face));
    });

    it('has consistent edge tables', () => {
      const seen = new Set<string>();
      const uses = new Array<number>(E).fill(0);
      solid.edges.forEach((e, index) => {
        expect(e.id).toBe(index);
        expect(e.a).toBeLessThan(e.b);
        expect(e.f0).toBeLessThan(e.f1);
        expect(e.a).toBeGreaterThanOrEqual(0);
        expect(e.b).toBeLessThan(V);
        expect(e.f0).toBeGreaterThanOrEqual(0);
        expect(e.f1).toBeLessThan(F);
        const key = `${e.a},${e.b}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        // both faces really contain both corners, and list this edge
        for (const f of [e.f0, e.f1]) {
          expect(solid.faces[f]).toContain(e.a);
          expect(solid.faces[f]).toContain(e.b);
          expect(solid.faceEdges[f]).toContain(e.id);
        }
      });
      for (let f = 0; f < F; f++) {
        const face = solid.faces[f]!;
        const sides = solid.faceEdges[f]!;
        expect(sides).toHaveLength(face.length);
        expect(new Set(sides).size).toBe(face.length);
        for (let i = 0; i < face.length; i++) {
          const e = solid.edges[sides[i]!]!;
          const from = face[i]!;
          const to = face[(i + 1) % face.length]!;
          expect([e.a, e.b]).toEqual([Math.min(from, to), Math.max(from, to)]);
          expect(e.f0 === f || e.f1 === f).toBe(true);
          uses[e.id] = uses[e.id]! + 1;
        }
      }
      // every edge is a side of exactly two faces
      expect(new Set(uses)).toEqual(new Set([2]));
      // the two faces of an edge run along it in opposite directions (a consistent outside)
      for (const e of solid.edges) {
        const direction = (f: number): number => {
          const face = solid.faces[f]!;
          const i = face.indexOf(e.a);
          return face[(i + 1) % face.length] === e.b ? 1 : -1;
        };
        expect(direction(e.f0) + direction(e.f1)).toBe(0);
      }
    });

    it('has the known dihedral angle at every edge', () => {
      const census: Record<string, number> = {};
      for (const e of solid.edges) {
        const m = solid.faces[e.f0]!.length;
        const n = solid.faces[e.f1]!.length;
        const key = `${Math.min(m, n)}-${Math.max(m, n)}`;
        census[key] = (census[key] ?? 0) + 1;
        const expected = known.edges[key];
        expect(expected, `an edge between a ${m}-gon and a ${n}-gon`).toBeDefined();
        const [, radians, degrees] = expected!;
        const stored = solid.dihedral[e.id]!;
        expect(stored).toBeCloseTo(radians, 9);
        expect(Math.abs(stored * DEG - degrees)).toBeLessThan(0.0006);
        // measured without the normals: the angle at the edge's middle between the two face centres
        const mid = vec.scale(vec.add(solid.vertices[e.a]!, solid.vertices[e.b]!), 0.5);
        const to0 = vec.normalize(vec.sub(faceCentre(solid, e.f0), mid));
        const to1 = vec.normalize(vec.sub(faceCentre(solid, e.f1), mid));
        expect(Math.acos(vec.dot(to0, to1))).toBeCloseTo(radians, 9);
      }
      const expectedCensus: Record<string, number> = {};
      for (const [key, value] of Object.entries(known.edges)) expectedCensus[key] = value[0];
      expect(census).toEqual(expectedCensus);
    });
  });
}

describe('faceCentre', () => {
  it('is the mean of the corners', () => {
    const cube = getSolid('cube');
    for (let f = 0; f < cube.faces.length; f++) {
      const c = faceCentre(cube, f);
      // a cube face's centre is half an edge from the origin along its normal
      expect(vec.distance(c, vec.scale(cube.normals[f]!, 0.5))).toBeLessThan(1e-12);
    }
  });
});
