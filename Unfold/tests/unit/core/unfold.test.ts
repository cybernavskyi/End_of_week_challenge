// Unfolding: the fold transforms, the flat net, the hinge timing and the overlap test.
import { describe, expect, it } from 'vitest';
import { SOLID_IDS, type Cuts, type FaceTree, type FlatNet, type Mat4, type Solid, type Vec2, type Vec3 } from '../../../src/contracts';
import {
  DEFAULT_STAGGER,
  buildTree,
  classicCuts,
  findOverlaps,
  flattenNet,
  foldTransforms,
  getSolid,
  hingeProgress,
  overlappingFaces,
  polygonsOverlap,
  seededRng,
  vec,
} from '../../../src/core';
import { cutUntilStuck, intersectionArea, signedArea } from './helpers';

const FOLDS = [0.05, 0.2, 0.37, 0.5, 0.63, 0.8, 0.95, 1] as const;

/** A handful of nets of a solid with their trees: the classic one and random ones, two roots each. */
function sampleTrees(solid: Solid, count = 5): { cuts: Cuts; tree: FaceTree }[] {
  const out: { cuts: Cuts; tree: FaceTree }[] = [];
  const nets: Cuts[] = [classicCuts(solid)];
  for (let seed = 1; seed <= count; seed++) nets.push(new Set(cutUntilStuck(solid, seededRng(seed * 977 + 3))));
  nets.forEach((cuts, i) => {
    out.push({ cuts, tree: buildTree(solid, cuts)! });
    out.push({ cuts, tree: buildTree(solid, cuts, (i * 5) % solid.faces.length)! });
  });
  return out;
}

/** How far a transform is from a rigid motion: a turn with no stretch or mirror, plus a shift. */
function rigidError(m: Mat4): number {
  const col = (c: number): Vec3 => [m[c * 4]!, m[c * 4 + 1]!, m[c * 4 + 2]!];
  const x = col(0);
  const y = col(1);
  const z = col(2);
  let worst = 0;
  worst = Math.max(worst, Math.abs(vec.dot(x, x) - 1), Math.abs(vec.dot(y, y) - 1), Math.abs(vec.dot(z, z) - 1));
  worst = Math.max(worst, Math.abs(vec.dot(x, y)), Math.abs(vec.dot(y, z)), Math.abs(vec.dot(z, x)));
  worst = Math.max(worst, Math.abs(vec.dot(vec.cross(x, y), z) - 1));
  worst = Math.max(worst, Math.abs(m[3]!), Math.abs(m[7]!), Math.abs(m[11]!), Math.abs(m[15]! - 1));
  return worst;
}

describe('foldTransforms', () => {
  for (const id of SOLID_IDS) {
    const solid = getSolid(id);
    const samples = sampleTrees(solid);

    it(`${id}: nothing moves at fold 0`, () => {
      for (const { tree } of samples) {
        for (const fold of [0, -0.5]) {
          const transforms = foldTransforms(solid, tree, fold);
          expect(transforms).toHaveLength(solid.faces.length);
          let worst = 0;
          for (const m of transforms) {
            expect(m).toHaveLength(16);
            for (let i = 0; i < 16; i++) worst = Math.max(worst, Math.abs(m[i]! - (i % 5 === 0 ? 1 : 0)));
          }
          expect(worst).toBeLessThan(1e-12);
        }
      }
    });

    it(`${id}: every transform is rigid and the root stays put`, () => {
      let worst = 0;
      let stretch = 0;
      for (const { tree } of samples) {
        for (const fold of FOLDS) {
          const transforms = foldTransforms(solid, tree, fold);
          const root = transforms[tree.root]!;
          for (let i = 0; i < 16; i++) expect(root[i]).toBe(i % 5 === 0 ? 1 : 0);
          for (let f = 0; f < solid.faces.length; f++) {
            worst = Math.max(worst, rigidError(transforms[f]!));
            // and directly: the distances between a face's own corners do not change
            const face = solid.faces[f]!;
            for (let i = 0; i < face.length; i++) {
              for (let j = i + 1; j < face.length; j++) {
                const before = vec.distance(solid.vertices[face[i]!]!, solid.vertices[face[j]!]!);
                const after = vec.distance(
                  vec.transformPoint(transforms[f]!, solid.vertices[face[i]!]!),
                  vec.transformPoint(transforms[f]!, solid.vertices[face[j]!]!),
                );
                stretch = Math.max(stretch, Math.abs(before - after));
              }
            }
          }
        }
      }
      expect(worst).toBeLessThan(1e-9);
      expect(stretch).toBeLessThan(1e-9);
    });

    it(`${id}: faces stay joined along every hinge at every fold`, () => {
      let gap = 0;
      for (const { tree } of samples) {
        for (const fold of [0, ...FOLDS]) {
          const transforms = foldTransforms(solid, tree, fold);
          for (let f = 0; f < solid.faces.length; f++) {
            const p = tree.parent[f]!;
            if (p < 0) continue;
            const edge = solid.edges[tree.hinge[f]!]!;
            for (const v of [edge.a, edge.b]) {
              const point = solid.vertices[v]!;
              gap = Math.max(gap, vec.distance(vec.transformPoint(transforms[f]!, point), vec.transformPoint(transforms[p]!, point)));
            }
          }
        }
      }
      expect(gap).toBeLessThan(1e-9);
    });

    it(`${id}: each hinge opens by its share of (pi - dihedral), outwards`, () => {
      let worst = 0;
      for (const { tree } of samples) {
        for (const fold of FOLDS) {
          const transforms = foldTransforms(solid, tree, fold);
          for (let f = 0; f < solid.faces.length; f++) {
            const p = tree.parent[f]!;
            if (p < 0) continue;
            const e = tree.hinge[f]!;
            const mine = vec.transformDirection(transforms[f]!, solid.normals[f]!);
            const theirs = vec.transformDirection(transforms[p]!, solid.normals[p]!);
            const between = Math.acos(Math.max(-1, Math.min(1, vec.dot(mine, theirs))));
            const progress = hingeProgress(fold, tree.depth[f]!, tree.maxDepth);
            const expected = (Math.PI - solid.dihedral[e]!) * (1 - progress);
            // acos loses precision near 0, hence the looser bound
            worst = Math.max(worst, Math.abs(between - expected));
          }
        }
      }
      expect(worst).toBeLessThan(1e-6);
    });

    it(`${id}: at fold 1 every face lies in the root's plane, facing the same way`, () => {
      let offPlane = 0;
      let offNormal = 0;
      for (const { tree } of samples) {
        for (const fold of [1, 1.5]) {
          for (const stagger of [DEFAULT_STAGGER, 0, 0.9]) {
            const transforms = foldTransforms(solid, tree, fold, stagger);
            const normal = solid.normals[tree.root]!;
            const d = vec.dot(normal, solid.vertices[solid.faces[tree.root]![0]!]!);
            for (let f = 0; f < solid.faces.length; f++) {
              offNormal = Math.max(offNormal, vec.distance(vec.transformDirection(transforms[f]!, solid.normals[f]!), normal));
              for (const v of solid.faces[f]!) {
                offPlane = Math.max(offPlane, Math.abs(vec.dot(normal, vec.transformPoint(transforms[f]!, solid.vertices[v]!)) - d));
              }
            }
          }
        }
      }
      expect(offPlane).toBeLessThan(1e-9);
      expect(offNormal).toBeLessThan(1e-9);
    });
  }
});

describe('flattenNet', () => {
  for (const id of SOLID_IDS) {
    const solid = getSolid(id);
    const samples = sampleTrees(solid);

    it(`${id}: keeps every edge length and every face's shape, counter-clockwise`, () => {
      let sideError = 0;
      let shapeError = 0;
      let areaError = 0;
      for (const { tree } of samples) {
        const net = flattenNet(solid, tree);
        expect(net.tree).toBe(tree);
        expect(net.polygons).toHaveLength(solid.faces.length);
        for (let f = 0; f < solid.faces.length; f++) {
          const face = solid.faces[f]!;
          const poly = net.polygons[f]!;
          const n = face.length;
          expect(poly).toHaveLength(n);
          for (let i = 0; i < n; i++) {
            const a = poly[i]!;
            const b = poly[(i + 1) % n]!;
            sideError = Math.max(sideError, Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - 1));
            for (let j = i + 1; j < n; j++) {
              const c = poly[j]!;
              const flat = Math.hypot(a[0] - c[0], a[1] - c[1]);
              shapeError = Math.max(shapeError, Math.abs(flat - vec.distance(solid.vertices[face[i]!]!, solid.vertices[face[j]!]!)));
            }
          }
          // positive area is counter-clockwise; the area of a regular n-gon of side 1
          areaError = Math.max(areaError, Math.abs(signedArea(poly) - n / (4 * Math.tan(Math.PI / n))));
        }
      }
      expect(sideError).toBeLessThan(1e-9);
      expect(shapeError).toBeLessThan(1e-9);
      expect(areaError).toBeLessThan(1e-9);
    });

    it(`${id}: joined faces share their hinge's two points, and only cut edges come apart`, () => {
      let gap = 0;
      for (const { cuts, tree } of samples) {
        const net = flattenNet(solid, tree);
        const where = (f: number, v: number): Vec2 => net.polygons[f]![solid.faces[f]!.indexOf(v)]!;
        for (const edge of solid.edges) {
          const gapA = Math.hypot(where(edge.f0, edge.a)[0] - where(edge.f1, edge.a)[0], where(edge.f0, edge.a)[1] - where(edge.f1, edge.a)[1]);
          const gapB = Math.hypot(where(edge.f0, edge.b)[0] - where(edge.f1, edge.b)[0], where(edge.f0, edge.b)[1] - where(edge.f1, edge.b)[1]);
          if (!cuts.has(edge.id)) gap = Math.max(gap, gapA, gapB);
        }
        for (let f = 0; f < solid.faces.length; f++) {
          if (tree.parent[f]! < 0) continue;
          const edge = solid.edges[tree.hinge[f]!]!;
          expect([edge.f0, edge.f1]).toContain(tree.parent[f]);
        }
      }
      expect(gap).toBeLessThan(1e-9);
    });

    it(`${id}: is the fold-1 position written in the root's plane, root at the middle with its first edge along x`, () => {
      let worst = 0;
      for (const { tree } of samples) {
        const net = flattenNet(solid, tree);
        const transforms = foldTransforms(solid, tree, 1);
        const points3: Vec3[] = [];
        const points2: Vec2[] = [];
        for (let f = 0; f < solid.faces.length; f++) {
          solid.faces[f]!.forEach((v, i) => {
            points3.push(vec.transformPoint(transforms[f]!, solid.vertices[v]!));
            points2.push(net.polygons[f]![i]!);
          });
        }
        // an isometry: every distance in the plane is the distance in space
        const step = Math.max(1, Math.floor(points3.length / 60));
        for (let i = 0; i < points3.length; i += step) {
          for (let j = i + 1; j < points3.length; j++) {
            const flat = Math.hypot(points2[i]![0] - points2[j]![0], points2[i]![1] - points2[j]![1]);
            worst = Math.max(worst, Math.abs(flat - vec.distance(points3[i]!, points3[j]!)));
          }
        }
        const root = net.polygons[tree.root]!;
        let cx = 0;
        let cy = 0;
        for (const p of root) {
          cx += p[0];
          cy += p[1];
        }
        worst = Math.max(worst, Math.abs(cx / root.length), Math.abs(cy / root.length));
        // first edge along +x
        worst = Math.max(worst, Math.abs(root[1]![0] - root[0]![0] - 1), Math.abs(root[1]![1] - root[0]![1]));
      }
      expect(worst).toBeLessThan(1e-9);
    });
  }
});

describe('hingeProgress', () => {
  const folds = Array.from({ length: 201 }, (_, i) => i / 200);

  it('is 0 at fold 0 and 1 at fold 1, whatever the depth', () => {
    for (const maxDepth of [1, 2, 3, 7, 12]) {
      for (let depth = 1; depth <= maxDepth; depth++) {
        for (const stagger of [DEFAULT_STAGGER, 0, 0.25, 0.8]) {
          expect(hingeProgress(0, depth, maxDepth, stagger)).toBe(0);
          expect(hingeProgress(1, depth, maxDepth, stagger)).toBe(1);
          expect(hingeProgress(-1, depth, maxDepth, stagger)).toBe(0);
          expect(hingeProgress(2, depth, maxDepth, stagger)).toBe(1);
        }
      }
    }
  });

  it('never goes back as the fold grows, and stays between 0 and 1', () => {
    for (const maxDepth of [1, 2, 3, 7, 12]) {
      for (let depth = 1; depth <= maxDepth; depth++) {
        let previous = 0;
        for (const fold of folds) {
          const now = hingeProgress(fold, depth, maxDepth);
          expect(now).toBeGreaterThanOrEqual(previous);
          expect(now).toBeGreaterThanOrEqual(0);
          expect(now).toBeLessThanOrEqual(1);
          previous = now;
        }
      }
    }
  });

  it('never lets a deeper hinge get ahead of a shallower one', () => {
    for (const maxDepth of [2, 3, 7, 12]) {
      for (const fold of folds) {
        for (let depth = 2; depth <= maxDepth; depth++) {
          expect(hingeProgress(fold, depth, maxDepth)).toBeLessThanOrEqual(hingeProgress(fold, depth - 1, maxDepth));
        }
      }
      // and the stagger is real: half way, the first hinges are well ahead of the last
      expect(hingeProgress(0.5, 1, maxDepth)).toBeGreaterThan(hingeProgress(0.5, maxDepth, maxDepth) + 0.3);
    }
  });

  it('has no jump at either end', () => {
    for (const maxDepth of [1, 2, 7]) {
      for (let depth = 1; depth <= maxDepth; depth++) {
        expect(hingeProgress(1e-6, depth, maxDepth)).toBeLessThan(1e-6);
        expect(hingeProgress(1 - 1e-6, depth, maxDepth)).toBeGreaterThan(1 - 1e-6);
      }
    }
  });

  it('opens every hinge together when the stagger is 0', () => {
    for (const fold of folds) {
      expect(hingeProgress(fold, 5, 5, 0)).toBeCloseTo(hingeProgress(fold, 1, 5, 0), 12);
    }
    expect(hingeProgress(0.5, 3, 5, 0)).toBeCloseTo(0.5, 12);
  });
});

const square = (x: number, y: number, size = 1): Vec2[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
];
const diamond = (cx: number, cy: number, r: number): Vec2[] => [
  [cx + r, cy],
  [cx, cy + r],
  [cx - r, cy],
  [cx, cy - r],
];
const DUMMY_TREE: FaceTree = { root: 0, parent: [-1], hinge: [-1], depth: [0], order: [0], maxDepth: 0 };

describe('polygonsOverlap', () => {
  const unit = square(0, 0);
  const cases: [string, Vec2[], Vec2[], boolean][] = [
    ['a clear overlap', unit, square(0.5, 0.5), true],
    ['the same square twice', unit, square(0, 0), true],
    ['touching along an edge', unit, square(1, 0), false],
    ['touching along part of an edge', unit, square(1, 0.5), false],
    ['touching at a corner', unit, square(1, 1), false],
    ['apart', unit, square(3, 0), false],
    ['one inside the other', square(0, 0, 4), square(1, 1), true],
    ['one inside the other, touching its edge', square(0, 0, 4), square(0, 1), true],
    ['a sliver of overlap', unit, square(0.999, 0), true],
    ['a sliver of a gap', unit, square(1.001, 0), false],
    ['a diamond past the corner, boxes overlapping', unit, diamond(1.6, 1.6, 1), false],
    ['a diamond over the corner', unit, diamond(1.4, 1.4, 1), true],
    ['a diamond touching the corner with its edge', unit, diamond(1.5, 1.5, 1), false],
    ['a triangle poking through an edge', unit, [[0.5, 0.5], [2, 0.4], [2, 0.6]], true],
    ['a triangle whose corner touches an edge', unit, [[1, 0.5], [2, 0.4], [2, 0.6]], false],
    ['a cross of two bars', [[-2, -0.1], [2, -0.1], [2, 0.1], [-2, 0.1]], [[-0.1, -2], [0.1, -2], [0.1, 2], [-0.1, 2]], true],
  ];
  for (const [name, p, q, expected] of cases) {
    it(`${name}: ${expected ? 'overlap' : 'no overlap'}`, () => {
      expect(polygonsOverlap(p, q)).toBe(expected);
      expect(polygonsOverlap(q, p)).toBe(expected);
      // the order the corners are listed in makes no difference
      expect(polygonsOverlap([...p].reverse(), q)).toBe(expected);
      // and it agrees with the area the two share
      expect(intersectionArea(p, q) > 1e-9).toBe(expected);
    });
  }

  it('is not fooled by size or place', () => {
    for (const k of [1e-2, 1, 1e3]) {
      const big = (p: Vec2[]): Vec2[] => p.map((v) => [v[0] * k + 50, v[1] * k - 20] as const);
      expect(polygonsOverlap(big(unit), big(square(1, 0)))).toBe(false);
      expect(polygonsOverlap(big(unit), big(square(0.9, 0)))).toBe(true);
    }
  });
});

describe('findOverlaps', () => {
  it('lists each overlapping pair once, lower face first', () => {
    const net: FlatNet = { tree: DUMMY_TREE, polygons: [square(0, 0), square(1, 0), square(0.5, 0.5), square(5, 5), square(5.2, 5.2)] };
    expect(findOverlaps(net)).toEqual([
      [0, 2],
      [1, 2],
      [3, 4],
    ]);
    expect(overlappingFaces(net)).toEqual(new Set([0, 1, 2, 3, 4]));
    const fine: FlatNet = { tree: DUMMY_TREE, polygons: [square(0, 0), square(1, 0), square(1, 1), square(0, 1)] };
    expect(findOverlaps(fine)).toEqual([]);
    expect(overlappingFaces(fine).size).toBe(0);
  });

  it('finds nothing in the classic net of any solid', () => {
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      const net = flattenNet(solid, buildTree(solid, classicCuts(solid))!);
      expect(findOverlaps(net), id).toEqual([]);
      let shared = 0;
      for (let f = 0; f < net.polygons.length; f++) {
        for (let g = f + 1; g < net.polygons.length; g++) shared = Math.max(shared, intersectionArea(net.polygons[f]!, net.polygons[g]!));
      }
      expect(shared, id).toBeLessThan(1e-9);
    }
  });

  // Edge unfoldings of the five Platonic solids never overlap (Horiyama and Shoji, 2011), so any
  // pair reported here would be a false alarm, for instance two faces that only touch.
  for (const id of ['tetrahedron', 'cube', 'octahedron', 'dodecahedron', 'icosahedron'] as const) {
    it(`${id}: no random net overlaps (a theorem), by either test`, () => {
      const solid = getSolid(id);
      let reported = 0;
      let shared = 0;
      for (let seed = 1; seed <= 150; seed++) {
        const cuts = new Set(cutUntilStuck(solid, seededRng(seed * 31 + 5)));
        const net = flattenNet(solid, buildTree(solid, cuts)!);
        reported += findOverlaps(net).length;
        for (let f = 0; f < net.polygons.length; f++) {
          for (let g = f + 1; g < net.polygons.length; g++) shared = Math.max(shared, intersectionArea(net.polygons[f]!, net.polygons[g]!));
        }
      }
      expect(reported).toBe(0);
      expect(shared).toBeLessThan(1e-9);
    });
  }

  for (const id of ['truncated-icosahedron', 'rhombicuboctahedron', 'icosidodecahedron', 'cuboctahedron'] as const) {
    it(`${id}: the reported pairs of random nets are exactly the pairs that share area`, () => {
      const solid = getSolid(id);
      let overlapping = 0;
      let nets = 0;
      let smallestReported = Infinity;
      let largestUnreported = 0;
      for (let seed = 1; seed <= 150; seed++) {
        const cuts = new Set(cutUntilStuck(solid, seededRng(seed * 53 + 9)));
        const net = flattenNet(solid, buildTree(solid, cuts)!);
        const pairs = findOverlaps(net);
        const reported = new Set(pairs.map(([f, g]) => `${f},${g}`));
        expect(reported.size).toBe(pairs.length);
        for (const [f, g] of pairs) expect(f).toBeLessThan(g);
        nets++;
        if (pairs.length > 0) overlapping++;
        for (let f = 0; f < net.polygons.length; f++) {
          for (let g = f + 1; g < net.polygons.length; g++) {
            const area = intersectionArea(net.polygons[f]!, net.polygons[g]!);
            if (reported.has(`${f},${g}`)) smallestReported = Math.min(smallestReported, area);
            else largestUnreported = Math.max(largestUnreported, area);
          }
        }
        // the faces marked are the faces of the pairs
        const marked = new Set<number>();
        for (const [f, g] of pairs) {
          marked.add(f);
          marked.add(g);
        }
        expect(overlappingFaces(net)).toEqual(marked);
      }
      expect(nets).toBe(150);
      expect(largestUnreported).toBeLessThan(1e-9);
      if (overlapping > 0) expect(smallestReported).toBeGreaterThan(1e-9);
      // Overlap is rare among random nets (about 1 in 200 for the truncated icosahedron, none seen
      // in 1,500 for the other three), so no number of overlapping nets is required here: the
      // next tests look for real ones.
      expect(overlapping).toBeLessThanOrEqual(nets);
    });
  }

  it('truncated icosahedron: a net that really overlaps, proved by a point inside both faces', () => {
    const solid = getSolid('truncated-icosahedron');
    let found = 0;
    for (let seed = 1; seed <= 700; seed++) {
      const cuts = new Set(cutUntilStuck(solid, seededRng(seed)));
      const net = flattenNet(solid, buildTree(solid, cuts)!);
      const pairs = findOverlaps(net);
      if (pairs.length === 0) continue;
      found++;
      expect(overlappingFaces(net).size).toBeGreaterThanOrEqual(2);
      const strictlyInside = (point: Vec2, poly: readonly Vec2[]): boolean =>
        poly.every((a, i) => {
          const b = poly[(i + 1) % poly.length]!;
          return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 1e-7;
        });
      for (const [f, g] of pairs) {
        const p = net.polygons[f]!;
        const q = net.polygons[g]!;
        expect(intersectionArea(p, q)).toBeGreaterThan(1e-6);
        // some point on a fine grid over the first face is strictly inside both
        let inside = false;
        const xs = p.map((v) => v[0]);
        const ys = p.map((v) => v[1]);
        const x0 = Math.min(...xs);
        const y0 = Math.min(...ys);
        const w = Math.max(...xs) - x0;
        const h = Math.max(...ys) - y0;
        for (let i = 0; i <= 200 && !inside; i++) {
          for (let j = 0; j <= 200 && !inside; j++) {
            const point: Vec2 = [x0 + (w * i) / 200, y0 + (h * j) / 200];
            inside = strictlyInside(point, p) && strictlyInside(point, q);
          }
        }
        expect(inside, `faces ${f} and ${g}, seed ${seed}`).toBe(true);
      }
    }
    // seed 63 is the first; a few more follow
    expect(found).toBeGreaterThanOrEqual(2);
  });

  it('agrees with the shared area on 3,000 random pairs of regular polygons', () => {
    const rng = seededRng(2026);
    const regular = (n: number, cx: number, cy: number, turn: number): Vec2[] => {
      const r = 1 / (2 * Math.sin(Math.PI / n));
      return Array.from({ length: n }, (_, i): Vec2 => [cx + r * Math.cos(turn + (2 * Math.PI * i) / n), cy + r * Math.sin(turn + (2 * Math.PI * i) / n)]);
    };
    let overlapping = 0;
    let apart = 0;
    let unclear = 0;
    for (let i = 0; i < 3000; i++) {
      const p = regular(3 + Math.floor(rng() * 4), 0, 0, rng() * 7);
      const q = regular(3 + Math.floor(rng() * 4), (rng() - 0.5) * 3.4, (rng() - 0.5) * 3.4, rng() * 7);
      const area = intersectionArea(p, q);
      const said = polygonsOverlap(p, q);
      if (area > 1e-6) {
        overlapping++;
        expect(said).toBe(true);
      } else if (area < 1e-13) {
        apart++;
        expect(said).toBe(false);
      } else {
        unclear++; // thinner than the test's own tolerance: either answer is right
      }
    }
    expect(overlapping).toBeGreaterThan(500);
    expect(apart).toBeGreaterThan(500);
    expect(unclear).toBeLessThan(10);
  });
});
