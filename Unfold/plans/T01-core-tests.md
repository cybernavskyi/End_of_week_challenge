---
id: T01
title: Core tests
status: planned
owns:
  - tests/unit/core/**
depends: [T00]
---

# T01 Core tests

## Goal

The model of architecture 3 proved against known answers, by an agent that did not write it.

## Approach

vitest, Node only. Read `src/core` and `src/contracts.ts`; test what architecture 7 lists under
"Unit" for the core. A defect in `src/core` is reported to the orchestrator, not fixed here.

## Checks

- Corners, edges, faces for all nine solids; every face regular and planar; edge length 1;
  dihedral angles against their known values.
- Classic net: a net, no overlap, for all nine. Random nets: always nets.
- An allowed cut never disconnects; V - 1 allowed cuts in any order always give a net.
- The flat net keeps every edge length and every face's shape.
- Spanning trees: tetrahedron 16, cube 384, octahedron 384, dodecahedron and icosahedron
  5,184,000. The cube has 11 nets up to symmetry and none of them overlaps.

## Progress

## Decision log
