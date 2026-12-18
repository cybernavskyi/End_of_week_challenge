---
id: T05
title: Pictures, README and release
status: in progress
owns:
  - README.md
  - docs/**
  - scripts/shots.mjs
depends: [T04]
---

# T05 Pictures, README and release

## Goal

The build's README with its lead clip, the card picture, and the release steps of the
repository's `docs/CHALLENGES.md`.

## Approach

- `scripts/shots.mjs` drives a served copy of the production build in GPU Chromium and writes the
  card picture and the frames of the clip; ffmpeg makes the GIF.
- README: what it is, how to use it, how it works, how to run it, what was verified and how,
  known limits, how it was built, build cost.

## Checks

- Card: 16:9, about 1200 px wide, under 300 KB. Clip: 16:9, under 4 MB.
- `node tools/gate.mjs` passes at the repository root.

## Progress

## Decision log
