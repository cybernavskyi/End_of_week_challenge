// The sheet's geometry (architecture 3): glue tabs on the cut edges, then the net with its tabs
// turned and scaled to fill the page inside the margin. Pure: no DOM, runs in Node tests.
import { PAPER_MM, type Cuts, type Paper, type Solid, type Vec2 } from '../contracts';
import { buildTree, findOverlaps, flattenNet, polygonsOverlap } from '../core';

/** The margin kept clear all round the page, in millimetres. */
export const MARGIN_MM = 10;
/** Room kept inside the margin for the width of the lines and the glow. */
const PAD_MM = 0.75;

/** A glue tab: a trapezoid standing on one side of a cut edge. */
export interface Tab {
  readonly edge: number;
  readonly face: number;
  /** The first two points are the edge it stands on; the other two are its free corners. */
  readonly points: readonly Vec2[];
  /** False when no shape on either side was free of collision and the least bad was kept. */
  readonly clear: boolean;
}

/** The number written inside a face beside a cut edge; both sides of the edge carry the same one. */
export interface Label {
  readonly edge: number;
  readonly face: number;
  readonly n: number;
  readonly at: Vec2;
}

export interface SheetLayout {
  readonly paper: Paper;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly landscape: boolean;
  readonly edgeMm: number;
  /** Every point below is in millimetres from the page's top left, y down. */
  readonly faces: readonly (readonly Vec2[])[];
  readonly overlapping: ReadonlySet<number>;
  readonly tabs: readonly Tab[];
  readonly labels: readonly Label[];
  readonly labelMm: number;
  /** Fold lines: every joined edge once, and the foot of every tab. */
  readonly folds: readonly (readonly [Vec2, Vec2])[];
  /** Cut lines: the cut edges without a tab, and the three free sides of every tab. */
  readonly cutLines: readonly (readonly Vec2[])[];
}

// ---- tabs ----

const TAB_HEIGHTS = [0.2, 0.13, 0.08];
/** The angle of a tab's sloping side at each end of the edge, in degrees. */
const TAB_ANGLES = [45, 34, 28, 22, 16, 10, 6];
/** The shortest top a tab may have, in edge lengths. */
const TAB_MIN_TOP = 0.12;

interface TabShape {
  readonly height: number;
  readonly insetA: number;
  readonly insetB: number;
  readonly area: number;
}

/** Every tab shape tried, the largest first: the full 45 degree trapezoid leads. */
const TAB_SHAPES: readonly TabShape[] = (() => {
  const shapes: TabShape[] = [];
  const seen = new Set<string>();
  for (const h of TAB_HEIGHTS) {
    for (const degA of TAB_ANGLES) {
      for (const degB of TAB_ANGLES) {
        const cotA = 1 / Math.tan((degA * Math.PI) / 180);
        const cotB = 1 / Math.tan((degB * Math.PI) / 180);
        const height = Math.min(h, (1 - TAB_MIN_TOP) / (cotA + cotB));
        const insetA = height * cotA;
        const insetB = height * cotB;
        const key = `${height.toFixed(5)},${insetA.toFixed(5)},${insetB.toFixed(5)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        shapes.push({ height, insetA, insetB, area: (height * (2 - insetA - insetB)) / 2 });
      }
    }
  }
  // the sort is stable, so equal areas keep the order they were made in
  return shapes.sort((p, q) => q.area - p.area || Math.abs(p.insetA - p.insetB) - Math.abs(q.insetA - q.insetB));
})();

/** The tab of `shape` on the edge from `a` to `b` of a counter-clockwise face (y up): it points away from the face. */
function tabPolygon(a: Vec2, b: Vec2, shape: TabShape): Vec2[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  // outward is to the right of a -> b; all three lengths scale with the edge
  const ox = dy * shape.height;
  const oy = -dx * shape.height;
  return [
    a,
    b,
    [b[0] + ox - dx * shape.insetB, b[1] + oy - dy * shape.insetB],
    [a[0] + ox + dx * shape.insetA, a[1] + oy + dy * shape.insetA],
  ];
}

interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

function discOf(poly: readonly Vec2[]): Disc {
  let x = 0;
  let y = 0;
  for (const v of poly) {
    x += v[0];
    y += v[1];
  }
  x /= poly.length;
  y /= poly.length;
  let r = 0;
  for (const v of poly) r = Math.max(r, Math.hypot(v[0] - x, v[1] - y));
  return { x, y, r };
}

interface Shape {
  readonly points: readonly Vec2[];
  readonly disc: Disc;
}

function collisions(points: readonly Vec2[], others: readonly Shape[], stopAtFirst: boolean): number {
  const d = discOf(points);
  let count = 0;
  for (const other of others) {
    if (Math.hypot(d.x - other.disc.x, d.y - other.disc.y) >= d.r + other.disc.r) continue;
    if (polygonsOverlap(points, other.points)) {
      count++;
      if (stopAtFirst) return count;
    }
  }
  return count;
}

/**
 * One tab for every cut edge, in net units (edge lengths, y up). Each cut edge is on the outline
 * twice; the tab goes on the side where the larger shape meets no face and no earlier tab. When
 * no shape is free on either side the smallest is kept where it meets the fewest.
 */
export function placeTabs(solid: Solid, cuts: Cuts, polygons: readonly (readonly Vec2[])[]): Tab[] {
  const obstacles: Shape[] = polygons.map((points) => ({ points, disc: discOf(points) }));
  const tabsOnFace = new Array<number>(polygons.length).fill(0);
  const tabs: Tab[] = [];
  const smallest = TAB_SHAPES[TAB_SHAPES.length - 1]!;
  for (const e of [...cuts].sort((p, q) => p - q)) {
    const edge = solid.edges[e]!;
    const sides = [edge.f0, edge.f1].map((face) => {
      const side = solid.faceEdges[face]!.indexOf(e);
      const poly = polygons[face]!;
      const a = poly[side]!;
      const b = poly[(side + 1) % poly.length]!;
      let rank = -1;
      let points: Vec2[] = [];
      for (let k = 0; k < TAB_SHAPES.length; k++) {
        const candidate = tabPolygon(a, b, TAB_SHAPES[k]!);
        if (collisions(candidate, obstacles, true) === 0) {
          rank = k;
          points = candidate;
          break;
        }
      }
      return { face, a, b, rank, points };
    });
    const [s0, s1] = [sides[0]!, sides[1]!];
    let pick: (typeof sides)[number];
    let clear = true;
    if (s0.rank >= 0 && s1.rank >= 0) {
      // the larger tab; then the face with fewer tabs so far; then the lower face
      if (s0.rank !== s1.rank) pick = s0.rank < s1.rank ? s0 : s1;
      else pick = tabsOnFace[s1.face]! < tabsOnFace[s0.face]! ? s1 : s0;
    } else if (s0.rank >= 0 || s1.rank >= 0) {
      pick = s0.rank >= 0 ? s0 : s1;
    } else {
      clear = false;
      const worst = sides.map((s) => {
        const points = tabPolygon(s.a, s.b, smallest);
        return { ...s, points, hits: collisions(points, obstacles, false) };
      });
      pick = worst[1]!.hits < worst[0]!.hits ? worst[1]! : worst[0]!;
    }
    tabsOnFace[pick.face]!++;
    obstacles.push({ points: pick.points, disc: discOf(pick.points) });
    tabs.push({ edge: e, face: pick.face, points: pick.points, clear });
  }
  return tabs;
}

// ---- the fit ----

export type Orientation = 'portrait' | 'landscape';

export interface Fit {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly landscape: boolean;
  /** How far the net is turned, in radians, counter-clockwise as drawn with y up. */
  readonly angle: number;
  /** Millimetres to one net unit. */
  readonly scale: number;
  /** A point of the net (y up) to a point of the page in millimetres (y down). */
  readonly place: (p: Vec2) => Vec2;
}

interface Box {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

function turnedBox(points: readonly Vec2[], angle: number): Box {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    const x = p[0] * c - p[1] * s;
    const y = p[0] * s + p[1] * c;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/**
 * Turns `points` through many angles on the page both ways up and keeps the placement where they
 * are largest inside the margin, centred. A page on its side holds exactly what an upright page
 * holds a quarter turn on, so the two tie, and a tie goes to the upright page: that is the way
 * every printer feeds.
 */
export function fitToPage(points: readonly Vec2[], paper: Paper, orientations: readonly Orientation[] = ['portrait', 'landscape']): Fit {
  const size = PAPER_MM[paper];
  let best: { scale: number; angle: number; landscape: boolean } | null = null;
  for (const orientation of orientations) {
    const landscape = orientation === 'landscape';
    const roomW = (landscape ? size.h : size.w) - 2 * (MARGIN_MM + PAD_MM);
    const roomH = (landscape ? size.w : size.h) - 2 * (MARGIN_MM + PAD_MM);
    const scaleAt = (angle: number): number => {
      const box = turnedBox(points, angle);
      return Math.min(roomW / Math.max(box.maxX - box.minX, 1e-9), roomH / Math.max(box.maxY - box.minY, 1e-9));
    };
    let angle = 0;
    let scale = -Infinity;
    // whole degrees over a half turn, then tenths about the best; a later angle must be clearly
    // better to win, so a net that fits as well upright stays upright
    for (let deg = 0; deg < 180; deg++) {
      const a = (deg * Math.PI) / 180;
      const s = scaleAt(a);
      if (s > scale * (1 + 1e-9)) {
        scale = s;
        angle = a;
      }
    }
    const coarse = angle;
    for (let step = -10; step <= 10; step++) {
      const a = coarse + (step * 0.1 * Math.PI) / 180;
      const s = scaleAt(a);
      if (s > scale * (1 + 1e-4)) {
        scale = s;
        angle = a;
      }
    }
    if (!best || scale > best.scale * (1 + 1e-6)) best = { scale, angle, landscape };
  }
  const { scale, angle, landscape } = best!;
  const widthMm = landscape ? size.h : size.w;
  const heightMm = landscape ? size.w : size.h;
  const box = turnedBox(points, angle);
  const midX = (box.minX + box.maxX) / 2;
  const midY = (box.minY + box.maxY) / 2;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const place = (p: Vec2): Vec2 => [
    widthMm / 2 + scale * (p[0] * c - p[1] * s - midX),
    heightMm / 2 - scale * (p[0] * s + p[1] * c - midY),
  ];
  return { widthMm, heightMm, landscape, angle, scale, place };
}

// ---- the whole layout ----

/** The sheet's geometry for these cuts on this paper; null when the cuts are not a net. */
export function layoutSheet(solid: Solid, cuts: Cuts, paper: Paper, orientations?: readonly Orientation[]): SheetLayout | null {
  const tree = buildTree(solid, cuts);
  if (!tree) return null;
  const net = flattenNet(solid, tree);
  const overlapping = new Set<number>();
  for (const [f, g] of findOverlaps(net)) {
    overlapping.add(f);
    overlapping.add(g);
  }
  const netTabs = placeTabs(solid, cuts, net.polygons);

  const all: Vec2[] = [];
  for (const poly of net.polygons) all.push(...poly);
  for (const tab of netTabs) all.push(...tab.points);
  const fit = fitToPage(all, paper, orientations);

  const faces = net.polygons.map((poly) => poly.map(fit.place));
  const tabs = netTabs.map((tab) => ({ ...tab, points: tab.points.map(fit.place) }));
  const tabOf = new Map<number, Tab>();
  for (const tab of tabs) tabOf.set(tab.edge, tab);

  const edgeMm = fit.scale;
  const labelMm = Math.min(3.4, Math.max(1.7, edgeMm * 0.15));
  const inset = Math.max(edgeMm * 0.13, labelMm * 0.85);

  const folds: [Vec2, Vec2][] = [];
  const cutLines: Vec2[][] = [];
  const labels: Label[] = [];
  const cutIds = [...cuts].sort((p, q) => p - q);
  const numberOf = new Map<number, number>();
  cutIds.forEach((e, i) => numberOf.set(e, i + 1));

  for (const edge of solid.edges) {
    const sides = cuts.has(edge.id) ? [edge.f0, edge.f1] : [edge.f0];
    for (const face of sides) {
      const side = solid.faceEdges[face]!.indexOf(edge.id);
      const poly = faces[face]!;
      const a = poly[side]!;
      const b = poly[(side + 1) % poly.length]!;
      if (!cuts.has(edge.id)) {
        folds.push([a, b]);
        continue;
      }
      const tab = tabOf.get(edge.id)!;
      if (tab.face === face) {
        folds.push([a, b]);
        cutLines.push([tab.points[0]!, tab.points[3]!, tab.points[2]!, tab.points[1]!]);
      } else {
        cutLines.push([a, b]);
      }
      // the number sits just inside the face: towards the face's middle from the middle of the edge
      const centre = discOf(poly);
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      const d = Math.hypot(centre.x - mx, centre.y - my) || 1;
      labels.push({
        edge: edge.id,
        face,
        n: numberOf.get(edge.id)!,
        at: [mx + ((centre.x - mx) / d) * inset, my + ((centre.y - my) / d) * inset],
      });
    }
  }

  return {
    paper,
    widthMm: fit.widthMm,
    heightMm: fit.heightMm,
    landscape: fit.landscape,
    edgeMm,
    faces,
    overlapping,
    tabs,
    labels,
    labelMm,
    folds,
    cutLines,
  };
}
