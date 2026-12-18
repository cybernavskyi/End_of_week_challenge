---
id: T06
title: A gallery of nets
status: done
owns:
  - src/core/shapes.ts
  - src/app/gallery.ts
  - src/app/gallery.css
  - tests/unit/core-shapes/**
  - tests/unit/app/gallery.test.ts
depends: [T00, T04]
---

# T06 A gallery of nets

Build-out after the first version. It adds a way in to the agreed cutting shortcuts (answer 6:
"Classic" and "Shuffle"); it changes nothing that was agreed.

## Goal

A row of small pictures of nets for the chosen solid. Tap one and the solid is cut that way and
opens. For the three small solids the row is complete and says so: both nets of the tetrahedron,
all 11 of the cube, all 11 of the octahedron, found by the page itself. For the six larger solids
it shows a handful of different random nets with a way to deal more.

## Approach

- `src/core/shapes.ts` (pure, like the rest of core):
  - `shapeKey(net: FlatNet): string`: the same for two flat nets exactly when one is the other
    turned, moved or mirrored. Try every frame (each face, each of its sides, both handednesses),
    write every face as rounded corner coordinates in that frame, sort, join, keep the smallest.
  - `allNets(solid)`: every set of V - 1 cuts that is a net, one per distinct shape, in a stable
    order (the classic net first), with its `overlaps` flag. Only for solids with at most a few
    thousand spanning trees (`countCuttings`): the tetrahedron, cube and octahedron. Null for
    the rest.
  - `sampleNets(solid, rng, count)`: `count` different non-overlapping nets from `randomCuts`,
    the classic net first, distinct by `shapeKey`.
- `src/app/gallery.ts`: `mountGallery(container, store)` draws the row from the store and
  redraws it when the solid changes; it marks the thumbnail whose shape is the current net.
  Thumbnails are inline SVG from `flattenNet`, turned so the net's longer side is level, in the
  page's cyan on dark. A tap calls `store.load(solidId, cuts)`. A "More" button deals another
  set for the large solids. Its styles are in `src/app/gallery.css`, imported by gallery.ts.
- The orchestrator (T04) adds the container to `index.html` and the one call in `src/main.ts`.

## Checks

- Unit: `shapeKey` is equal for a net and its mirror image and its rotations, and differs for
  two different cube nets; `allNets` gives 2, 11 and 11 with none overlapping and the classic one
  first; `sampleNets` gives distinct, non-overlapping nets and is the same for the same seed.
- In a browser on a built copy, desktop and phone size: the row shows, a tap opens that net,
  the current net is marked, nothing overflows sideways.

## Progress

- [x] `src/core/shapes.ts`: `shapeKey`, `allNets` (with `hasAllNets` and `ALL_NETS_LIMIT`),
  `sampleNets`, the `ShapedNet` type.
- [x] `tests/unit/core-shapes/shapes.test.ts`: 39 tests. Measured there, in Node on the build
  machine: `shapeKey` of a truncated icosahedron net about 0.4 ms; `sampleNets` of 8 at most
  5 ms for any solid; all the octahedron's nets about 25 ms, once.
- [x] `src/app/gallery.ts` and `src/app/gallery.css`: the caption, the row, the pressed mark,
  More.
- [x] `tests/unit/app/gallery.test.ts`: 15 tests of the parts that need no page (the picture of
  a net, the seed, the wording).
- [x] Driven in headless Chromium on a built copy (scratch script in `.tmp/T06/`), at 1280 x 800
  and at 390 x 844 with touch: 80 checks, and the screenshots looked at. Cube 11, tetrahedron 2,
  octahedron 11, each large solid 8 and More; a tap opens that net and marks it; Classic marks
  the first; More deals seven new ones; the gallery is 72 px high on the phone; nothing overflows
  sideways; no console error.
- [ ] On a real phone: not done in this run.

## Decision log

- 2026-12-18: `shapeKey` tries only the faces farthest from the middle of the net as frames, not
  every face. Which faces are farthest does not change when the net is turned, moved or mirrored,
  so the key is the one the plan describes; it took 3.4 ms for 32 faces with every pentagon as a
  frame and takes 0.4 ms this way, and listing the octahedron's nets went from about 100 ms to 25.
- 2026-12-18: Coordinates are rounded to 1/4096 of an edge, a power of two, so that the halves
  and quarters these nets are full of never sit on a rounding boundary.
- 2026-12-18: `allNets` and `sampleNets` return `ShapedNet` (`cuts`, the flat `net`, `key`,
  `overlaps`), so the gallery draws without unfolding again. `sampleNets` takes a fourth,
  optional argument, the shapes to leave out: More passes every shape dealt so far for the solid.
- 2026-12-18: More keeps the classic net first and changes the other seven. The first deal is
  seeded from the solid's id, so it is the same on every visit; going to another solid and back
  starts it again.
- 2026-12-18: In the side panel the pictures wrap, six to a line (two lines), because a row that
  scrolls sideways is awkward with a mouse and the panel has the room. On a phone it is one line
  of 50 px pictures that scrolls sideways, 72 px high with its caption.
- 2026-12-18: The caption for the tetrahedron is "Both nets of the tetrahedron", not "All 2".
- 2026-12-18: A net of more than 20 faces is drawn with a 0.75 px line and no glow when marked;
  at 1 px the pentagons and squares of the 26 and 32 face nets filled in.
- 2026-12-18: The gallery is filled when it is mounted and again only when the solid changes or
  More is pressed. A change of cuts works out one `shapeKey` and moves the mark; a change of
  fold, paper or style does nothing (the cuts are the same object).
