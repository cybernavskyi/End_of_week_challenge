// The shape of a net and the lists of nets the gallery shows (plans/T06-gallery.md).
import { describe, expect, it } from 'vitest';
import { SOLID_IDS, type FlatNet, type SolidId, type Vec2 } from '../../../src/contracts';
import { buildTree, classicCuts, countCuttings, cutsNeeded, findOverlaps, flattenNet, getSolid, isNet, randomCuts, seededRng } from '../../../src/core';
import { ALL_NETS_LIMIT, allNets, hasAllNets, sampleNets, shapeKey } from '../../../src/core/shapes';

const SMALL: readonly SolidId[] = ['tetrahedron', 'cube', 'octahedron'];
const LARGE: readonly SolidId[] = SOLID_IDS.filter((id) => !SMALL.includes(id));

const flat = (id: SolidId, cuts: ReadonlySet<number>, root?: number): FlatNet => {
  const solid = getSolid(id);
  const tree = buildTree(solid, cuts, root);
  if (!tree) throw new Error('not a net');
  return flattenNet(solid, tree);
};

/** The net turned by `angle`, moved by (`dx`, `dy`) and, if asked, mirrored first. */
const moved = (net: FlatNet, angle: number, dx: number, dy: number, mirror: boolean): FlatNet => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const polygons = net.polygons.map((poly) =>
    poly.map((p): Vec2 => {
      const x = mirror ? -p[0] : p[0];
      return [x * c - p[1] * s + dx, x * s + p[1] * c + dy];
    }),
  );
  // a mirrored net lists its corners clockwise, and the faces in another order: neither may matter
  return { tree: net.tree, polygons: mirror ? polygons.map((poly) => [...poly].reverse()).reverse() : polygons };
};

describe('shapeKey', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: the same when the net is turned, moved or mirrored`, () => {
      const solid = getSolid(id);
      const rng = seededRng(7);
      for (const cuts of [classicCuts(solid), randomCuts(solid, rng), randomCuts(solid, rng)]) {
        const net = flat(id, cuts);
        const key = shapeKey(net);
        expect(key.length).toBeGreaterThan(0);
        expect(shapeKey(moved(net, 0.7391, 3.21, -8.4, false))).toBe(key);
        expect(shapeKey(moved(net, -2.113, -40.5, 17.25, false))).toBe(key);
        expect(shapeKey(moved(net, 1.0472, 0.333, 5.5, true))).toBe(key);
        expect(shapeKey(moved(net, 0, 0, 0, true))).toBe(key);
      }
    });

    it(`${id}: the same whichever face the net is laid out from`, () => {
      const solid = getSolid(id);
      const cuts = randomCuts(solid, seededRng(11));
      const key = shapeKey(flat(id, cuts));
      const step = Math.max(1, Math.floor(solid.faces.length / 6));
      for (let root = 0; root < solid.faces.length; root += step) expect(shapeKey(flat(id, cuts, root))).toBe(key);
    });
  }

  it('differs for every two of the cube nets', () => {
    const nets = allNets(getSolid('cube'))!;
    const keys = new Set(nets.map((n) => n.key));
    expect(keys.size).toBe(nets.length);
    expect(shapeKey(nets[0]!.net)).not.toBe(shapeKey(nets[1]!.net));
  });

  it('differs for nets of different solids', () => {
    const keys = new Set(SOLID_IDS.map((id) => shapeKey(flat(id, classicCuts(getSolid(id))))));
    expect(keys.size).toBe(SOLID_IDS.length);
  });

  it('sorts every spanning tree of the cube into 11 shapes and of the tetrahedron into 2', () => {
    // independent of allNets: grow random nets and count the shapes seen
    const rng = seededRng(2026);
    const cube = getSolid('cube');
    const tetra = getSolid('tetrahedron');
    const cubeKeys = new Set<string>();
    const tetraKeys = new Set<string>();
    for (let i = 0; i < 600; i++) {
      cubeKeys.add(shapeKey(flat('cube', randomCuts(cube, rng, 1))));
      tetraKeys.add(shapeKey(flat('tetrahedron', randomCuts(tetra, rng, 1))));
    }
    expect(cubeKeys.size).toBe(11);
    expect(tetraKeys.size).toBe(2);
  });

  it('is quick for the largest solid', () => {
    const solid = getSolid('truncated-icosahedron');
    const net = flat('truncated-icosahedron', classicCuts(solid));
    shapeKey(net);
    const start = performance.now();
    for (let i = 0; i < 20; i++) shapeKey(net);
    const each = (performance.now() - start) / 20;
    console.log(`shapeKey, truncated icosahedron: ${each.toFixed(2)} ms`);
    expect(each).toBeLessThan(60);
  });
});

describe('allNets', () => {
  const expected: Readonly<Record<string, number>> = { tetrahedron: 2, cube: 11, octahedron: 11 };
  for (const id of SMALL) {
    it(`${id}: ${expected[id]} nets, none overlapping, the classic one first`, () => {
      const solid = getSolid(id);
      expect(hasAllNets(solid)).toBe(true);
      const nets = allNets(solid)!;
      expect(nets).not.toBeNull();
      expect(nets.length).toBe(expected[id]);
      expect(new Set(nets.map((n) => n.key)).size).toBe(nets.length);
      for (const n of nets) {
        expect(n.cuts.size).toBe(cutsNeeded(solid));
        expect(isNet(solid, n.cuts)).toBe(true);
        expect(n.overlaps).toBe(false);
        expect(findOverlaps(n.net)).toEqual([]);
        expect(n.net.polygons.length).toBe(solid.faces.length);
        expect(shapeKey(flat(id, n.cuts))).toBe(n.key);
      }
      expect([...nets[0]!.cuts].sort((a, b) => a - b)).toEqual([...classicCuts(solid)].sort((a, b) => a - b));
      // worked out once
      expect(allNets(solid)).toBe(nets);
    });
  }

  for (const id of LARGE) {
    it(`${id}: too many to list`, () => {
      const solid = getSolid(id);
      expect(countCuttings(solid) > ALL_NETS_LIMIT).toBe(true);
      expect(hasAllNets(solid)).toBe(false);
      expect(allNets(solid)).toBeNull();
    });
  }
});

describe('sampleNets', () => {
  for (const id of LARGE) {
    it(`${id}: 8 different nets with no overlap, the classic first, the same for the same seed`, () => {
      const solid = getSolid(id);
      const start = performance.now();
      const nets = sampleNets(solid, seededRng(5), 8);
      const took = performance.now() - start;
      console.log(`sampleNets, ${id}: ${took.toFixed(0)} ms`);
      expect(nets.length).toBe(8);
      expect(new Set(nets.map((n) => n.key)).size).toBe(8);
      for (const n of nets) {
        expect(isNet(solid, n.cuts)).toBe(true);
        expect(n.overlaps).toBe(false);
        expect(findOverlaps(n.net)).toEqual([]);
      }
      expect(nets[0]!.key).toBe(shapeKey(flat(id, classicCuts(solid))));
      const again = sampleNets(solid, seededRng(5), 8);
      expect(again.map((n) => n.key)).toEqual(nets.map((n) => n.key));
      const other = sampleNets(solid, seededRng(6), 8);
      expect(other.map((n) => n.key)).not.toEqual(nets.map((n) => n.key));
    });
  }

  it('leaves out the shapes it is told to skip, and deals on from where the generator is', () => {
    const solid = getSolid('dodecahedron');
    const rng = seededRng(99);
    const first = sampleNets(solid, rng, 8);
    const skip = new Set(first.map((n) => n.key));
    const second = sampleNets(solid, rng, 8, skip);
    expect(second.length).toBe(8);
    expect(second[0]!.key).toBe(first[0]!.key);
    for (const n of second.slice(1)) expect(skip.has(n.key)).toBe(false);
  });

  it('gives what there is when a solid has fewer shapes than asked for', () => {
    const nets = sampleNets(getSolid('tetrahedron'), seededRng(1), 8);
    expect(nets.length).toBe(2);
    expect(sampleNets(getSolid('cube'), seededRng(1), 0)).toEqual([]);
  });
});
