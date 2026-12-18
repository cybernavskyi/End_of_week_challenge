---
id: T03
title: The printed sheet
status: planned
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
- `printSheet(sheet)` prints only the sheet, at true size, from a hidden frame; `saveSvg(sheet,
  name)` downloads it. These two touch the DOM and live in their own file.

## Checks

- Unit: the sheet fits inside the page and margin for all nine solids on both papers; every cut
  edge has its number twice and exactly one tab; the SVG parses and has one polygon per face;
  no tab overlaps a face in the classic nets.
- In a browser: print preview shows one page with the net at the stated edge length.

## Progress

## Decision log
