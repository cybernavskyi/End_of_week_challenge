---
id: T01
title: Core tests
status: done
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

- [x] Solids (`tests/unit/core/solids.test.ts`, 103 tests): counts, Euler, edge length, planar
      regular convex faces, winding and normals, edge tables, face census, circumradius, dihedral
      angles (stored, and measured again without the normals).
- [x] Cuts and trees (`graph.test.ts`, 59 tests, 4 of them expected failures): `canCut`, allowed
      cuts in random order, `isNet`, `buildTree` and its default root, `countCuttings`.
- [x] Unfolding and overlap (`unfold.test.ts`, 107 tests): fold transforms, the flat net,
      `hingeProgress`, `polygonsOverlap`, `findOverlaps`, a real overlapping net.
- [x] Ready-made nets and the census (`nets.test.ts`, 44 tests): `classicCuts`, the Latin cross,
      `randomCuts`, and every net of the tetrahedron (2), cube (11) and octahedron (11).
- [x] Checks: `npx vitest run tests/unit/core` 309 passed and 4 expected failures in about 1.2 s;
      `npx tsc --noEmit -p tsconfig.json` exit 0; `npx eslint tests/unit/core --max-warnings 0`
      exit 0.

## Decision log

- 2026-12-18: `tests/unit/core/helpers.ts` holds this task's own union-find tree test, polygon
  clipping and lattice shape code, so each check compares two independent routes to an answer.
- 2026-12-18: The count of cuttings is also checked against the spanning trees of the corner
  graph (the dual), by a separate elimination modulo three primes, and against the published
  numbers for the four Archimedean solids. A first version of that cross-check, with unreduced
  whole-number elimination, did not finish and was replaced.
- 2026-12-18: Overlap among random nets is rare: 34 of 4,500 random nets of the truncated
  icosahedron overlapped, and none of 2,100 for each other solid. The real overlapping net is
  therefore looked for on the truncated icosahedron only (first at seed 63). No random net of a
  Platonic solid may be reported as overlapping, which is a theorem (Horiyama and Shoji, 2011),
  so those runs test for false alarms.
- 2026-12-18: Four `it.fails` tests record one doubt in `src/core/graph.ts`: `canCut` and `isNet`
  accept an id that is not a whole number (0.5, NaN). Reported to the orchestrator; not fixed here.
- 2026-12-18 (orchestrator): the doubt was fixed in `src/core/graph.ts` (`Number.isInteger` in `canCut`
  and `isNet`), so the four `it.fails` tests are ordinary tests now; `hingeProgress` also clamps its
  stagger to 0.9. The suite: 313 tests in this folder, all passing.
