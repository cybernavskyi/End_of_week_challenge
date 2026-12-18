---
id: T05
title: Pictures, README and release
status: done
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

- [x] `scripts/shots.mjs`: the card, three views, two sheets and the clip's frames from a served
  copy of the production build; the GIF is made with ffmpeg at 10 frames a second, 800 px wide,
  112 colours, no dither (3.6 MB).
- [x] README: what it is, how it works, how to run it, what was verified, known limits, how it
  was made with the four incidents of the run, build cost.
- [x] Manifest entry, third-party notice, the root README's gallery.
- [x] First-version gate: PASS at 05:44 (clean-tree member skipped: work went on beside it).
- [ ] Release gate, tag `unfold-v1.0.0`, push, Pages run, live check: recorded in the run's
  closeout report, since they come after the last commit.

## Decision log

- 2026-12-18: the clip is 16:9 as recorded (960 x 540 scaled to 800 x 450), so the README's clip
  is also the index card's clip; no separate crop.
- 2026-12-18: pictures were retaken after every change to the look; the last set is from the
  build with violet uncuttable edges.
