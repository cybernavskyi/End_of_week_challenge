// The printed sheet: tabs, numbers, the fit to the page and the SVG, for every solid on both papers.
import { describe, expect, it } from 'vitest';
import { PAPER_MM, SOLID_IDS, type Paper, type Sheet, type Solid, type Vec2 } from '../../../src/contracts';
import { classicCuts, cutsFromJoined, cutsNeeded, getSolid, overlapCount, polygonsOverlap, randomCuts, seededRng } from '../../../src/core';
import { buildSheet } from '../../../src/print';
import { printCss } from '../../../src/print/dom';
import { MARGIN_MM, fitToPage, layoutSheet } from '../../../src/print/layout';
import { OVERLAP_NOTE } from '../../../src/print/svg';

const PAPERS: readonly Paper[] = ['letter', 'a4'];
const EPS = 0.011; // the SVG is written to a hundredth of a millimetre

function polygonsOf(svg: string, cls: string): Vec2[][] {
  const out: Vec2[][] = [];
  const re = new RegExp(`<polygon class="${cls}"[^>]*points="([^"]+)"`, 'g');
  for (const m of svg.matchAll(re)) {
    out.push(
      m[1]!.split(' ').map((pair) => {
        const [x, y] = pair.split(',').map(Number);
        return [x!, y!] as const;
      }),
    );
  }
  return out;
}

function numbersOf(svg: string): { edge: number; n: number; x: number; y: number }[] {
  const re = /<text class="number" data-edge="(\d+)" x="([-\d.]+)" y="([-\d.]+)">(\d+)<\/text>/g;
  return [...svg.matchAll(re)].map((m) => ({ edge: Number(m[1]), x: Number(m[2]), y: Number(m[3]), n: Number(m[4]) }));
}

/** A simple check that every tag opened is closed, in order, and nothing is left over. */
function isWellFormed(svg: string): boolean {
  const stack: string[] = [];
  let rest = svg;
  const tag = /<(\/?)([A-Za-z][\w-]*)((?:\s+[\w:-]+="[^"<>]*")*)\s*(\/?)>/g;
  let last = 0;
  for (const m of svg.matchAll(tag)) {
    // between tags there may be text, but never a stray angle bracket
    if (/[<>]/.test(svg.slice(last, m.index))) return false;
    last = m.index + m[0].length;
    const [, closing, name, , selfClosing] = m;
    if (closing) {
      if (stack.pop() !== name) return false;
    } else if (!selfClosing) {
      stack.push(name!);
    }
  }
  rest = svg.slice(last);
  return stack.length === 0 && rest.trim() === '' && svg.startsWith('<svg ') && svg.trimEnd().endsWith('</svg>');
}

function expectInsideMargin(sheet: Sheet): void {
  const points = [...polygonsOf(sheet.svg, 'face'), ...polygonsOf(sheet.svg, 'tab')].flat();
  expect(points.length).toBeGreaterThan(0);
  for (const [x, y] of points) {
    expect(x).toBeGreaterThanOrEqual(MARGIN_MM - EPS);
    expect(x).toBeLessThanOrEqual(sheet.widthMm - MARGIN_MM + EPS);
    expect(y).toBeGreaterThanOrEqual(MARGIN_MM - EPS);
    expect(y).toBeLessThanOrEqual(sheet.heightMm - MARGIN_MM + EPS);
  }
}

/** The cuts that leave a random spanning tree of the faces (shuffled edges, joined while they link two pieces). */
function wildCuts(solid: Solid, seed: number): Set<number> {
  const rng = seededRng(seed);
  const order = solid.edges.map((e) => e.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const piece = solid.faces.map((_, f) => f);
  const find = (f: number): number => {
    while (piece[f] !== f) f = piece[f]!;
    return f;
  };
  const joined = new Set<number>();
  for (const e of order) {
    const edge = solid.edges[e]!;
    const p = find(edge.f0);
    const q = find(edge.f1);
    if (p === q) continue;
    piece[p] = q;
    joined.add(e);
  }
  return cutsFromJoined(solid, joined);
}

describe('the sheet of the classic net', () => {
  for (const id of SOLID_IDS) {
    for (const paper of PAPERS) {
      it(`${id} on ${paper}`, () => {
        const solid = getSolid(id);
        const cuts = classicCuts(solid);
        const sheet = buildSheet(solid, cuts, { paper, style: 'plain' })!;
        expect(sheet).not.toBeNull();

        // the page
        const page = PAPER_MM[paper];
        expect([sheet.widthMm, sheet.heightMm]).toEqual(sheet.landscape ? [page.h, page.w] : [page.w, page.h]);
        expect(sheet.svg).toContain(`width="${sheet.widthMm}mm" height="${sheet.heightMm}mm" viewBox="0 0 ${sheet.widthMm} ${sheet.heightMm}"`);
        expect(sheet.paper).toBe(paper);
        expect(sheet.overlaps).toBe(false);

        // the whole drawing inside the margin, and filling the room in one direction at least
        expectInsideMargin(sheet);
        const all = [...polygonsOf(sheet.svg, 'face'), ...polygonsOf(sheet.svg, 'tab')].flat();
        const spanX = Math.max(...all.map((p) => p[0])) - Math.min(...all.map((p) => p[0]));
        const spanY = Math.max(...all.map((p) => p[1])) - Math.min(...all.map((p) => p[1]));
        const fill = Math.max(spanX / (sheet.widthMm - 2 * MARGIN_MM), spanY / (sheet.heightMm - 2 * MARGIN_MM));
        expect(fill).toBeGreaterThan(0.98);
        expect(fill).toBeLessThanOrEqual(1 + 1e-6);

        // the edge on paper: positive, sensible, and the length the faces are really drawn at
        expect(sheet.edgeMm).toBeGreaterThan(5);
        expect(sheet.edgeMm).toBeLessThan(140);
        const faces = polygonsOf(sheet.svg, 'face');
        expect(faces.length).toBe(solid.faces.length);
        expect(sheet.faceCount).toBe(solid.faces.length);
        for (const poly of faces) {
          for (let i = 0; i < poly.length; i++) {
            const a = poly[i]!;
            const b = poly[(i + 1) % poly.length]!;
            expect(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - sheet.edgeMm)).toBeLessThan(0.03);
          }
        }

        // one tab and two matching numbers for every cut edge
        expect(sheet.tabCount).toBe(cutsNeeded(solid));
        expect(sheet.tabCount).toBe(solid.vertices.length - 1);
        const tabEdges = [...sheet.svg.matchAll(/<polygon class="tab" data-edge="(\d+)"/g)].map((m) => Number(m[1]));
        expect([...tabEdges].sort((p, q) => p - q)).toEqual([...cuts].sort((p, q) => p - q));
        const numbers = numbersOf(sheet.svg);
        expect(numbers.length).toBe(2 * cuts.size);
        const byEdge = new Map<number, number[]>();
        for (const label of numbers) byEdge.set(label.edge, [...(byEdge.get(label.edge) ?? []), label.n]);
        expect(byEdge.size).toBe(cuts.size);
        const used = new Set<number>();
        for (const e of cuts) {
          const pair = byEdge.get(e)!;
          expect(pair.length).toBe(2);
          expect(pair[0]).toBe(pair[1]);
          used.add(pair[0]!);
        }
        expect([...used].sort((p, q) => p - q)).toEqual(Array.from({ length: cuts.size }, (_, i) => i + 1));

        // the document
        expect(isWellFormed(sheet.svg)).toBe(true);
        expect(sheet.svg).not.toMatch(/NaN|undefined|Infinity/);
        expect(sheet.svg).not.toMatch(/<script|<style|<filter|href|url\(|<image|<foreignObject/i);
        expect(sheet.svg).toContain(solid.name);
        expect(sheet.svg).toMatch(new RegExp(`edge ${Math.round(sheet.edgeMm)} mm - ${paper === 'a4' ? 'A4' : 'Letter'} - Unfold`));
        expect(sheet.svg).toContain('>50 mm</text>');
        const bar = /<path class="scale"[^>]* d="M([\d.]+) [\d.]+V[\d.]+H([\d.]+)V/.exec(sheet.svg)!;
        expect(Number(bar[2]) - Number(bar[1])).toBeCloseTo(50, 6);
      });
    }
  }
});

describe('tabs', () => {
  for (const id of SOLID_IDS) {
    it(`${id}: no tab of the classic net lies over a face or another tab`, () => {
      const solid = getSolid(id);
      const cuts = classicCuts(solid);
      const layout = layoutSheet(solid, cuts, 'letter')!;
      expect(layout.tabs.length).toBe(cuts.size);
      for (const tab of layout.tabs) {
        expect(tab.clear).toBe(true);
        for (const face of layout.faces) expect(polygonsOverlap(tab.points, face)).toBe(false);
        for (const other of layout.tabs) if (other !== tab) expect(polygonsOverlap(tab.points, other.points)).toBe(false);
      }
    });

    it(`${id}: every tab stands on its own cut edge, outside its face, no wider and no taller than allowed`, () => {
      const solid = getSolid(id);
      const cuts = classicCuts(solid);
      const layout = layoutSheet(solid, cuts, 'a4')!;
      for (const tab of layout.tabs) {
        expect(cuts.has(tab.edge)).toBe(true);
        const edge = solid.edges[tab.edge]!;
        expect([edge.f0, edge.f1]).toContain(tab.face);
        const face = layout.faces[tab.face]!;
        const side = solid.faceEdges[tab.face]!.indexOf(tab.edge);
        const [a, b, c, d] = tab.points as [Vec2, Vec2, Vec2, Vec2];
        expect(a).toEqual(face[side]);
        expect(b).toEqual(face[(side + 1) % face.length]);
        // the top is shorter than the foot and lies within it
        const ux = (b[0] - a[0]) / layout.edgeMm;
        const uy = (b[1] - a[1]) / layout.edgeMm;
        const along = (p: Vec2): number => (p[0] - a[0]) * ux + (p[1] - a[1]) * uy;
        const away = (p: Vec2): number => Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux);
        expect(along(d)).toBeGreaterThan(0);
        expect(along(c)).toBeGreaterThan(along(d));
        expect(along(c)).toBeLessThan(layout.edgeMm);
        expect(away(c)).toBeCloseTo(away(d), 6);
        expect(away(c)).toBeGreaterThan(0.03 * layout.edgeMm);
        expect(away(c)).toBeLessThanOrEqual(0.2 * layout.edgeMm + 1e-9);
        // away from the face: the tab's free corners are on the other side of the edge from the face's middle
        const cx = face.reduce((s, p) => s + p[0], 0) / face.length;
        const cy = face.reduce((s, p) => s + p[1], 0) / face.length;
        const sideOf = (p: Vec2): number => (p[0] - a[0]) * uy - (p[1] - a[1]) * ux;
        expect(Math.sign(sideOf(c))).toBe(-Math.sign(sideOf([cx, cy])));
      }
      // the numbers are inside their faces
      for (const label of layout.labels) {
        const face = layout.faces[label.face]!;
        const dot: Vec2[] = [
          [label.at[0] - 0.01, label.at[1] - 0.01],
          [label.at[0] + 0.01, label.at[1] - 0.01],
          [label.at[0], label.at[1] + 0.01],
        ];
        expect(polygonsOverlap(dot, face)).toBe(true);
      }
    });
  }
});

describe('buildSheet', () => {
  const cube = getSolid('cube');

  it('returns null when the cuts are not a net', () => {
    expect(buildSheet(cube, new Set(), { paper: 'letter', style: 'plain' })).toBeNull();
    expect(buildSheet(cube, new Set([0, 1, 2]), { paper: 'a4', style: 'neon' })).toBeNull();
    const tooMany = new Set(cube.edges.map((e) => e.id));
    expect(buildSheet(cube, tooMany, { paper: 'letter', style: 'plain' })).toBeNull();
    expect(layoutSheet(cube, new Set(), 'letter')).toBeNull();
  });

  it('gives the same sheet for the same input', () => {
    for (const id of ['cube', 'icosidodecahedron'] as const) {
      const solid = getSolid(id);
      const first = buildSheet(solid, classicCuts(solid), { paper: 'a4', style: 'neon' })!;
      const second = buildSheet(solid, new Set([...classicCuts(solid)].reverse()), { paper: 'a4', style: 'neon' })!;
      expect(second).toEqual(first);
    }
  });

  it('draws the two styles differently, with the same geometry', () => {
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      const cuts = classicCuts(solid);
      const plain = buildSheet(solid, cuts, { paper: 'letter', style: 'plain' })!;
      const neon = buildSheet(solid, cuts, { paper: 'letter', style: 'neon' })!;
      expect(neon.svg).not.toBe(plain.svg);
      expect(neon.style).toBe('neon');
      expect(plain.style).toBe('plain');
      for (const colour of ['#0d0818', '#3df5ff', '#ff3df0']) {
        expect(neon.svg).toContain(colour);
        expect(plain.svg).not.toContain(colour);
      }
      expect(polygonsOf(neon.svg, 'face')).toEqual(polygonsOf(plain.svg, 'face'));
      expect(polygonsOf(neon.svg, 'tab')).toEqual(polygonsOf(plain.svg, 'tab'));
      expect(neon.edgeMm).toBe(plain.edgeMm);
      expect(isWellFormed(neon.svg)).toBe(true);
      expect(neon.svg).not.toMatch(/NaN|undefined|Infinity/);
      expect(neon.svg).not.toMatch(/<script|<style|<filter|href|url\(|<image|<foreignObject/i);
      expect(polygonsOf(neon.svg, 'face').length).toBe(solid.faces.length);
      // the page itself stays white in both
      expect(neon.svg).toMatch(/<rect class="page"[^>]*fill="#ffffff"/);
    }
  });

  it('fills a known page: the cube on Letter', () => {
    const sheet = buildSheet(cube, classicCuts(cube), { paper: 'letter', style: 'plain' })!;
    // a cube's net is at best 4 edges by 3 with tabs round it, so the edge is well under a third of the page
    expect(sheet.edgeMm).toBeGreaterThan(40);
    expect(sheet.edgeMm).toBeLessThan(PAPER_MM.letter.h / 4);
  });

  it('fits random nets too, with a number pair and a tab for every cut', () => {
    for (const id of SOLID_IDS) {
      const solid = getSolid(id);
      for (const seed of [1, 2, 3]) {
        const cuts = randomCuts(solid, seededRng(seed * 977 + id.length), 12);
        for (const paper of PAPERS) {
          const sheet = buildSheet(solid, cuts, { paper, style: 'neon' })!;
          expectInsideMargin(sheet);
          expect(sheet.tabCount).toBe(solid.vertices.length - 1);
          expect(polygonsOf(sheet.svg, 'tab').length).toBe(sheet.tabCount);
          expect(numbersOf(sheet.svg).length).toBe(2 * sheet.tabCount);
          expect(isWellFormed(sheet.svg)).toBe(true);
          expect(sheet.svg).not.toMatch(/NaN|undefined|Infinity/);
        }
      }
    }
  });

  it('still draws a net that lies over itself, and says so', () => {
    const solid = getSolid('truncated-icosahedron');
    let cuts: Set<number> | null = null;
    // about one random tree in a hundred of this solid overlaps; seed 281 is the first that does
    for (let seed = 281; seed <= 2000 && !cuts; seed++) {
      const candidate = wildCuts(solid, seed);
      const overlaps = overlapCount(solid, candidate);
      if (overlaps > 0 && Number.isFinite(overlaps)) cuts = candidate;
    }
    expect(cuts).not.toBeNull();
    for (const style of ['plain', 'neon'] as const) {
      const sheet = buildSheet(solid, cuts!, { paper: 'a4', style })!;
      expect(sheet.overlaps).toBe(true);
      expect(sheet.svg).toContain(OVERLAP_NOTE);
      expect(sheet.svg).toContain('cannot be cut from one sheet');
      expect(sheet.svg).toContain('data-overlap="true"');
      expect(polygonsOf(sheet.svg, 'face').length).toBe(solid.faces.length);
      expect(sheet.tabCount).toBe(solid.vertices.length - 1);
      expectInsideMargin(sheet);
      expect(isWellFormed(sheet.svg)).toBe(true);
    }
    const clean = buildSheet(solid, classicCuts(solid), { paper: 'a4', style: 'plain' })!;
    expect(clean.svg).not.toContain(OVERLAP_NOTE);
    expect(clean.svg).not.toContain('data-overlap');
  });
});

describe('the fit', () => {
  it('holds as much on a page on its side as on an upright page, and prefers the upright one', () => {
    const solid = getSolid('dodecahedron');
    const cuts = classicCuts(solid);
    const both = layoutSheet(solid, cuts, 'letter')!;
    const upright = layoutSheet(solid, cuts, 'letter', ['portrait'])!;
    const onSide = layoutSheet(solid, cuts, 'letter', ['landscape'])!;
    expect(upright.landscape).toBe(false);
    expect(onSide.landscape).toBe(true);
    expect([onSide.widthMm, onSide.heightMm]).toEqual([PAPER_MM.letter.h, PAPER_MM.letter.w]);
    expect(Math.abs(onSide.edgeMm / upright.edgeMm - 1)).toBeLessThan(1e-3);
    expect(both.landscape).toBe(false);
    expect(both.edgeMm).toBe(upright.edgeMm);
    for (const p of [...onSide.faces, ...onSide.tabs.map((t) => t.points)].flat()) {
      expect(p[0]).toBeGreaterThanOrEqual(MARGIN_MM);
      expect(p[0]).toBeLessThanOrEqual(onSide.widthMm - MARGIN_MM);
      expect(p[1]).toBeGreaterThanOrEqual(MARGIN_MM);
      expect(p[1]).toBeLessThanOrEqual(onSide.heightMm - MARGIN_MM);
    }
  });

  it('turns a long strip to lie along the page', () => {
    // a strip 6 long and 1 wide fits best along the long side of the page, turned a little
    const strip: Vec2[] = [
      [0, 0],
      [6, 0],
      [6, 1],
      [0, 1],
    ];
    const fit = fitToPage(strip, 'a4');
    const flat = Math.min((210 - 20) / 6, (297 - 20) / 1);
    const upright = Math.min((210 - 20) / 1, (297 - 20) / 6);
    expect(fit.scale).toBeGreaterThan(Math.max(flat, upright) * 0.99);
    const placed = strip.map(fit.place);
    const xs = placed.map((p) => p[0]);
    const ys = placed.map((p) => p[1]);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(105, 6);
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(148.5, 6);
    expect(Math.hypot(placed[1]![0] - placed[0]![0], placed[1]![1] - placed[0]![1])).toBeCloseTo(6 * fit.scale, 6);
  });
});

describe('the print rules', () => {
  it('name the page at its true size and hide everything but the sheet', () => {
    const css = printCss(215.9, 279.4);
    expect(css).toContain('@page { size: 215.9mm 279.4mm; margin: 0; }');
    expect(css).toContain('@media print');
    expect(css).toContain('body > *:not(#unfold-print-sheet) { display: none !important; }');
    expect(css).toMatch(/^#unfold-print-sheet \{ display: none; \}/);
  });
});
