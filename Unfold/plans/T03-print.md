---
id: T03
title: The printed sheet
status: done
owns:
  - src/print/**
  - tests/unit/print/**
depends: [T00]
---

# T03 The printed sheet

## Goal

The flat net as a sheet of paper: glue tabs, matching numbers, fitted to Letter or A4, in a plain
and a neon style, printed at true size or saved as SVG (architecture 2 and 3).

## Approach

- `buildSheet(solid, cuts, options)` returns the `Sheet` of `src/contracts.ts`; pure, no DOM, so
  it runs in Node tests.
- Tabs: a trapezoid on one of each cut edge's two sides, on the side where it meets no face and
  no earlier tab if there is one; narrower when neither side is free.
- Fit: try the net at many angles, keep the smallest bounding box that fits the page inside a
  10 mm margin, portrait or landscape; scale to fill it.
- SVG in millimetres (`width="215.9mm"`, a matching `viewBox`). Plain: black cut lines, dashed
  fold lines, small grey numbers. Neon: near-black faces, cyan fold lines, magenta cut lines.
- `printSheet(sheet)` prints only the sheet, at true size, from a holder in the page itself that
  only print rules show (not a hidden frame: see the Decision log); `saveSvg(sheet, name)`
  downloads it. These two touch the DOM and live in their own file, `src/print/dom.ts`.

## Checks

- Unit: the sheet fits inside the page and margin for all nine solids on both papers; every cut
  edge has its number twice and exactly one tab; the SVG parses and has one polygon per face;
  no tab overlaps a face in the classic nets.
- In a browser: print preview shows one page with the net at the stated edge length.

## Progress

- [x] `src/print/layout.ts`: tabs (`placeTabs`), the fit (`fitToPage`), the whole geometry in
  millimetres (`layoutSheet`).
- [x] `src/print/svg.ts`: the SVG in both styles, the caption, the 50 mm scale bar, the overlap
  tint and note.
- [x] `src/print/sheet.ts` (`buildSheet`), `src/print/dom.ts` (`printSheet`, `saveSvg`),
  `src/print/index.ts`.
- [x] `tests/unit/print/sheet.test.ts`: 45 tests, all nine solids on both papers.
- [x] Looked at in headless Chromium (scratch scripts in `.tmp/T03/`): cube, dodecahedron,
  truncated icosahedron, icosidodecahedron and rhombicuboctahedron, both styles, and a net that
  overlaps itself.
- [x] Print check in headless Chromium: the real `printSheet` on a dark full-height grid page,
  `page.pdf()` gives one page of the paper's size with the faces at the stated edge length
  (cube on Letter, dodecahedron on A4, truncated icosahedron on Letter).
- [ ] Printed on paper, and printed from Chrome on Android: not done; no printer or phone in
  this run.

## Decision log

- 2026-12-18: A tab's two sloping sides are chosen separately (45 degrees down to 6), and the
  tab is lowered when they would meet. In a narrow gap between two faces (36 degrees on the
  dodecahedron, 12 on the truncated icosahedron) a symmetric 45 degree tab cannot fit on either
  side; a tab that is steep at the open end and shallow at the gap end can. The largest shape
  that meets nothing wins; between two equal sides, the face with fewer tabs so far.
- 2026-12-18: The edge that carries a tab is drawn as a fold line (dashed), and the tab's three
  free sides as cut lines: that is where the scissors and the crease really go. The other side
  of the pair is a plain cut line.
- 2026-12-18: Numbers follow the cut edges' ids in rising order (1 for the lowest), so the same
  cuts always give the same numbers whatever order they were made in.
- 2026-12-18: The fit tries both ways up, but a page on its side holds exactly what an upright
  page holds a quarter turn on, so the two always tie and the tie goes to upright. `landscape`
  is therefore false in practice. Upright is what every printer feeds, and a phone's print
  window may not honour a page turned by CSS. `layoutSheet` and `fitToPage` take the list of
  orientations, and a test forces the page on its side to keep that path working.
- 2026-12-18: The drawing keeps 0.75 mm clear inside the 10 mm margin for the width of the
  lines and the neon glow.
- 2026-12-18: The SVG has no style sheet, only presentation attributes: a `<style>` inside an
  SVG placed in a page would apply to the whole page. Overlapping faces keep `class="face"`
  exactly and carry `data-overlap="true"` and their own fill.
- 2026-12-18: The caption is plain ASCII ("Cube - edge 61 mm - Letter - Unfold"), the edge
  rounded to a whole millimetre; the exact length is `Sheet.edgeMm`.
- 2026-12-18: `printSheet` does not use a hidden frame (Chrome on Android does not print one):
  the sheet goes into a holder appended to `body`, hidden on screen, with `@page` at the paper's
  size and `@media print` rules that hide every other child of `body`. The holder is 0.5 mm
  shorter than the page, clipping only white margin, so rounding cannot start a second page.
- 2026-12-18: The holder is not removed at `afterprint` itself but at the visitor's next touch
  or key press after it, or after ten minutes, or at the next `printSheet`. Assumed, not tested:
  on Android the print window can ask the page to draw itself again when the paper is changed,
  and the sheet must still be there. On a desktop browser this is invisible.
- 2026-12-18: Observed while testing: of 3,000 random spanning trees, 27 of the truncated
  icosahedron's overlapped and none of the icosidodecahedron's, rhombicuboctahedron's or
  cuboctahedron's. The overlap test therefore uses a fixed seed (281) on the truncated
  icosahedron.
