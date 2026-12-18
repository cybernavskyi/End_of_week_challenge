---
id: T09
title: Ready-made nets are cut one edge at a time
status: done
owns:
  - src/app/perform.ts
  - tests/unit/app/perform.test.ts
depends: [T04, T06, T08]
---

# T09 Ready-made nets are cut one edge at a time

Build-out after the first version, by the orchestrator. Nothing that was agreed changes: Classic,
Shuffle and the gallery give the same nets; they are now seen being cut.

## Goal

Classic, Shuffle and a net picked in the gallery do not drop a finished net on the solid. The
solid closes, the cuts run along its edges one after another in the order scissors would make
them (under a second in all, the snips rising in pitch), and at the last cut it opens. A visitor
who has not yet cut by hand sees what cutting is.

## Approach

- `scissorOrder(solid, cuts)`: the cuts of a net form a tree over the corners; walk it from one
  end. Every prefix of that order is a set of allowed cuts.
- `createPerformer(store, instant)`: `play(solidId, cuts)` loads no cuts, then adds them by the
  clock, about 70 ms a cut and never more than 900 ms in all. If anything else changes the cuts
  or the solid meanwhile, it stops and leaves them alone. With reduced motion, or for a net that
  comes from the address, the cuts are made at once.
- `src/main.ts` hands the controls and the gallery a store whose `classic`, `shuffle` and `load`
  go through the performer. `window.__unfold.busy()` tells the smoke test when it has finished.
- The snip is not played more often than every 30 ms.

## Checks

- Unit: the order makes every cut once, each allowed in its turn, ends on a net, and walks.
- Smoke: every check that follows Classic, Shuffle or a gallery pick waits for `busy()` to be
  false and then passes as before; with reduced motion the net is there at once.

## Progress

- [x] `src/app/perform.ts`, wired in `src/main.ts` through a store wrapper (`staged`); 4 unit tests.
- [x] `scripts/smoke.mjs` and `scripts/shots.mjs` wait for `busy()`; the smoke test passes in
  Chromium, Firefox and WebKit.
- [x] Looked at as a burst of pictures: from closed, and with another net open.

## Decision log

- 2026-12-18: when a net is already open the cutting waits until the solid is drawn folded shut
  (asked of the view every 50 ms, for at most 2 s). First tried with a fixed wait, which a small
  solid outran on a slow engine: the release pass saw new cuts painted on the old net while it was
  still closing, and without any wait a small solid jumped from the old net half folded to the
  new one (second visitor pass).
- 2026-12-18: the show ends just before its last cut is loaded, and the performer calls back when
  a show ends or is stopped, so the status line and the smoke test see a finished state.
- 2026-12-18: Rejoin all and a solid chip cancel a show even before its first cut (second review).
- 2026-12-18: Classic pressed on a solid that already shows its classic net plays it again from
  closed. Kept: it reads as a replay.
