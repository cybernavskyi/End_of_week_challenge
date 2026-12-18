---
id: T02
title: The 3D view
status: done
owns:
  - src/view/**
  - dev/view/**
depends: [T00]
---

# T02 The 3D view

## Goal

The solid on screen: dark glass faces, glowing edges, a neon grid floor, orbit by drag, tap an
edge to cut it, and the unfolding animation (architecture 2, 4 and 6).

## Approach

- three.js. `createView(canvas)` returns the `View` of `src/contracts.ts`.
- Faces: one mesh, positions rewritten each frame from `foldTransforms`. Inside and outside in
  slightly different tones. Overlapping faces tinted red.
- Edges: `LineSegments2` drawn twice (wide soft, thin bright, additive). Joined cyan, cut
  magenta. A cut edge splits into two when the solid opens, one on each face.
- Picking: project every edge to the screen and take the nearest within a finger's width; a drag
  is not a tap. Edges facing away lose to edges in front.
- The view eases its fold towards the target fold; the root face comes to rest on the floor and
  the camera eases to look down on the flat net, then back.
- Reduced motion: no idle turning, fold changes snap.
- Device pixel ratio capped at 2; render on demand when nothing moves.

## Checks

- `npm run check` passes.
- In a browser on a built copy: all nine solids draw; a tap on an edge reports that edge; a drag
  does not; the classic net opens flat and closes; nothing is logged to the console.

## Progress

- [x] `createView(canvas)` returns the `View` of the contracts; throws an Error without WebGL.
- [x] Scenery: sky with a horizon glow, grid floor that fades with distance (`scenery.ts`).
- [x] Faces: one mesh as fans of triangles, depth first and colour second, inside lighter than
      outside, overlapping faces tinted red as the net opens (`model.ts`).
- [x] Edges: two line segments an edge, drawn three times (a faint one through the glass, a wide
      soft one, a thin bright one), additive; cut edges come apart when the solid opens
      (`lines.ts`, `model.ts`).
- [x] Fold animation towards the target, about 1.7 s for a full open; a net that is undone closes
      with its old tree; a different net closes fast, then opens.
- [x] Placement: the root face comes to rest on the floor, the net's middle under the camera's
      target; the camera eases to a raised view that fits the flat net.
- [x] Input: drag to orbit, wheel and pinch to zoom (clamped), tap or click an edge.
- [x] Picking in screen space; hover highlight with a mouse; the white flash of a refused cut.
- [x] Reduced motion: no idle turn, the fold snaps.
- [x] Render on demand; device pixel ratio capped at 2; `resize()` and `dispose()`.
- [x] `dev/view/`: a page for the view alone, used for every check below.
- [x] Checked in GPU Chromium at 1280 x 800 and at 390 x 844 with touch: all nine solids draw,
      taps, drags, pinch, wheel, hover, flash, swap of nets, the slider, resize, dispose, reduced
      motion, an empty console. Type check and lint clean on `src/view` and `dev/view`.
- [ ] `npm run check` on the whole project and the check on a built copy: left to T05, since the
      app and the tests were being written by other tasks at the same time.

## Decision log

- 2026-12-18: Own orbit camera, not `OrbitControls`. The camera has two rest poses (shut and
  open) and eases between them with the fold; a drag has to add to that, and a tap has to be told
  from a drag by the same pointer code.
- 2026-12-18: The glass is drawn depth first, colour second (`LessEqualDepth`), so only the
  nearest face is blended over the floor whatever order the faces are in. Edges behind it are
  shown by a third, faint line pass with no depth test.
- 2026-12-18: The soft glow is `LineMaterial` with its fragment shader patched in
  `onBeforeCompile`: brightness falls off across the line's width. Two string replacements in the
  three.js 0.187 shader; a three.js upgrade has to check that both still match (the glow would go
  hard, with no error).
- 2026-12-18: Each edge has two segments, one for each face. The second is drawn black (nothing,
  in additive blending) until the edge has come apart in the drawn tree, and fades in over the
  first tenth of the fold so that the edge does not jump in brightness.
- 2026-12-18: Which edges are apart follows the tree being drawn, not the cuts, so a net that is
  closing after an edge was rejoined keeps both of that edge's lines until it is shut.
- 2026-12-18: Faces carry the colour of their edges a little way in (an attribute on the fan
  triangles), which reads as the neon lighting the glass and needs no extra pass.
- 2026-12-18: Picking. Shut, an edge neither of whose faces looks at the camera is "behind": it
  is tappable only within half the reach and loses to any edge in view within reach. Open, every
  edge counts as in view, and among edges about as near the pointer the nearer to the camera wins.
  So a tap at `edgeScreenPosition(e)` reports `e` for an edge in view; for an edge behind the
  glass it reports the edge in front when one is within reach.
- 2026-12-18: The net is centred by its bounding box, and when it is longer one way the camera
  turns (by at most a quarter turn) so the long side lies along the long side of the frame. The
  fit distance is exact for the net's corners at the rest pose, with a 12% margin. A resize
  refits the distance but does not turn the camera again.
- 2026-12-18: Fold speed is a constant 0.72 a second with a short eased tail (the hinges are
  already eased in the core), 1.1 for closing an undone net and 2.6 for the fast close before a
  different net. Not made faster for small solids.
- 2026-12-18: With reduced motion, or open and at rest, no frames are drawn, so `frameCount()`
  stands still. A test must not wait for it to rise except after a change.
- 2026-12-18: `dev/view/**` was given to this task by the orchestrator; it is not in `owns` above.
