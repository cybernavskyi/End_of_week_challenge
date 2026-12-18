---
id: T02
title: The 3D view
status: planned
owns:
  - src/view/**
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

## Decision log
