// The shape of a flat net, and the different shapes a solid has (plans/T06-gallery.md).
// Two nets have the same shape when one is the other turned, moved or mirrored.
import { type Cuts, type FlatNet, type Rng, type Solid } from '../contracts';
import { buildTree, countCuttings, isNet } from './graph';
import { classicCuts, randomCuts } from './nets';
import { findOverlaps, flattenNet } from './unfold';

/** One net of a solid, as the gallery shows it. */
export interface ShapedNet {
  readonly cuts: Cuts;
  readonly net: FlatNet;
  /** `shapeKey(net)`. */
  readonly key: string;
  /** True when faces of the flat net lie over each other. */
  readonly overlaps: boolean;
}

/**
 * Coordinates are rounded to 1/4096 of an edge. A power of two, so that the halves, quarters and
 * eighths that do turn up in these nets are never on a rounding boundary.
 */
const GRID = 4096;
/** Room for a rounded coordinate (well under 2^20 for any net here) when two are packed in one number. */
const SPAN = 1 << 21;
/** Two faces are equally far from the middle of the net when their squared distances differ by less. */
const FAR_EPS = 1e-6;

/**
 * A string that is the same for two flat nets exactly when one is the other turned, moved or
 * mirrored. Every frame is tried: each side of each face laid from (0, 0) to (1, 0) with the face
 * above it, and its mirror image. In each frame every face is written as its rounded corners,
 * sorted; the faces are sorted; the smallest writing is the key.
 *
 * Only the faces farthest from the middle of the net are used as frames. Which faces those are
 * does not change when the net is turned, moved or mirrored, so the key is the same as if every
 * face had been tried, and there are one or two of them where there were up to 32.
 */
export function shapeKey(net: FlatNet): string {
  const polygons = net.polygons;
  // the middle of the net: the mean of every corner of every face
  let mx = 0;
  let my = 0;
  let corners = 0;
  for (const poly of polygons) {
    for (const p of poly) {
      mx += p[0];
      my += p[1];
      corners++;
    }
  }
  if (corners === 0) return '';
  mx /= corners;
  my /= corners;
  const far = polygons.map((poly) => {
    let cx = 0;
    let cy = 0;
    for (const p of poly) {
      cx += p[0];
      cy += p[1];
    }
    return (cx / poly.length - mx) ** 2 + (cy / poly.length - my) ** 2;
  });
  let farthest = 0;
  for (const d of far) farthest = Math.max(farthest, d);

  let best = '';
  const faceKeys = new Array<string>(polygons.length);
  for (let g = 0; g < polygons.length; g++) {
    // ties are exact to about 1e-12; faces that are really nearer are nearer by far more than this
    if (far[g]! < farthest - FAR_EPS) continue;
    const frame = polygons[g]!;
    for (let i = 0; i < frame.length; i++) {
      const a = frame[i]!;
      const b = frame[(i + 1) % frame.length]!;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ux = (b[0] - a[0]) / len;
      const uy = (b[1] - a[1]) / len;
      for (let mirror = 0; mirror < 2; mirror++) {
        for (let f = 0; f < polygons.length; f++) {
          const poly = polygons[f]!;
          const packed = new Array<number>(poly.length);
          for (let k = 0; k < poly.length; k++) {
            const dx = poly[k]![0] - a[0];
            const dy = poly[k]![1] - a[1];
            const along = dx * ux + dy * uy;
            const x = Math.round((mirror === 1 ? len - along : along) * GRID);
            const y = Math.round((dy * ux - dx * uy) * GRID);
            packed[k] = (x + SPAN / 2) * SPAN + (y + SPAN / 2);
          }
          packed.sort((p, q) => p - q);
          faceKeys[f] = packed.join(',');
        }
        const key = [...faceKeys].sort().join(';');
        if (best === '' || key < best) best = key;
      }
    }
  }
  return best;
}

function shaped(solid: Solid, cuts: Cuts): ShapedNet | null {
  const tree = buildTree(solid, cuts);
  if (!tree) return null;
  const net = flattenNet(solid, tree);
  return { cuts, net, key: shapeKey(net), overlaps: findOverlaps(net).length > 0 };
}

/** Above this many ways to cut a solid open, nobody lists them all. */
export const ALL_NETS_LIMIT = 5000n;

/** True when `allNets` lists this solid: the tetrahedron, the cube and the octahedron. */
export function hasAllNets(solid: Solid): boolean {
  return countCuttings(solid) <= ALL_NETS_LIMIT;
}

const allCache = new Map<string, readonly ShapedNet[] | null>();

/**
 * Every net of a small solid, one per shape, the classic net first and the rest in the order their
 * cuts come when counted up (lowest edge ids first). Found by trying every set of V - 1 edges, so
 * null for a solid with more than `ALL_NETS_LIMIT` ways to cut it. Worked out once for each solid.
 */
export function allNets(solid: Solid): readonly ShapedNet[] | null {
  const cached = allCache.get(solid.id);
  if (cached !== undefined) return cached;
  let result: ShapedNet[] | null = null;
  if (hasAllNets(solid)) {
    result = [];
    const seen = new Set<string>();
    const classic = shaped(solid, classicCuts(solid));
    if (classic) {
      result.push(classic);
      seen.add(classic.key);
    }
    const edgeCount = solid.edges.length;
    const size = solid.vertices.length - 1;
    // every set of `size` edge ids, in counting order
    const pick = Array.from({ length: size }, (_, i) => i);
    while (size > 0 && size <= edgeCount) {
      const cuts = new Set(pick);
      if (isNet(solid, cuts)) {
        const found = shaped(solid, cuts);
        if (found && !seen.has(found.key)) {
          seen.add(found.key);
          result.push(found);
        }
      }
      let i = size - 1;
      while (i >= 0 && pick[i] === edgeCount - size + i) i--;
      if (i < 0) break;
      pick[i]!++;
      for (let j = i + 1; j < size; j++) pick[j] = pick[j - 1]! + 1;
    }
  }
  allCache.set(solid.id, result);
  return result;
}

/**
 * Up to `count` nets of different shapes that do not overlap: the classic net first, then random
 * ones from `randomCuts`. Shapes in `skip` are left out (the classic net is not). It gives fewer
 * than `count` when the generator keeps dealing shapes it has dealt before.
 */
export function sampleNets(solid: Solid, rng: Rng, count: number, skip?: ReadonlySet<string>): ShapedNet[] {
  const out: ShapedNet[] = [];
  const seen = new Set<string>();
  const classic = shaped(solid, classicCuts(solid));
  if (classic && count > 0) {
    out.push(classic);
    seen.add(classic.key);
  }
  for (let tries = count * 6; out.length < count && tries > 0; tries--) {
    const found = shaped(solid, randomCuts(solid, rng));
    if (!found || found.overlaps || seen.has(found.key) || skip?.has(found.key)) continue;
    seen.add(found.key);
    out.push(found);
  }
  return out;
}
