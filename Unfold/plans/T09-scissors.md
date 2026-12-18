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

## Decision log
