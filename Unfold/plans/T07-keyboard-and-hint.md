---
id: T07
title: Cutting from the keyboard, and a first-visit hint
status: done
owns:
  - src/app/keys.ts
  - src/app/hint.ts
  - tests/unit/app/keys.test.ts
depends: [T02, T04]
---

# T07 Cutting from the keyboard, and a first-visit hint

Build-out after the first version. From 2026-12-18 05:30 this task also holds `src/view/**` and
`dev/view/**` (T02 is done and its builder has finished), and it makes one approved change to
`src/contracts.ts`: two methods added to `View`.

## Goal

- Everything a pointer can do to the solid, the keyboard can do: with the canvas focused, the
  arrow keys move a mark from edge to edge, Enter or Space cuts or rejoins the marked edge.
- A visitor who does nothing for a moment on a first visit sees one edge pulse, so "tap an edge"
  has something to point at.

## Approach

- Contract change (approved by the orchestrator): `View.markEdge(edgeId | null)` draws the same
  highlight the pointer's hover draws, on that edge, until it is changed; idle turning stops while
  an edge is marked. `View.neighbourEdge(from, direction)` returns the edge in view whose middle
  is nearest to `from`'s middle in that screen direction (`'left' | 'right' | 'up' | 'down'`), or,
  with `from` null, the edge in view nearest the middle of the canvas; null when none is in view.
- `src/app/keys.ts`: `mountKeys(canvas, view, store, ui)`. The canvas is focusable (the
  orchestrator adds `tabindex="0"`). When it gains focus from the keyboard an edge is marked;
  arrows move the mark; Enter and Space call `store.tapEdge` and report through `ui.tapped`, with
  `view.flashEdge` for a refused cut; Escape or blur removes the mark. The mark is checked again
  after every store change (a solid change, a net opening) and moved to an edge in view.
  The pure part (which key does what) is a function tested in Node.
- `src/app/hint.ts`: `mountHint(canvas, view, store)`. On a closed solid with no cuts, after
  about 2.5 s with no pointer or key input, one edge in view pulses (marked, unmarked) three
  times; again every 7 s; it stops for good at the first pointer or key input or the first cut.
  Not with reduced motion. Never while the keyboard holds the mark.

## Checks

- Unit: the key map.
- In a browser on a built copy: Tab reaches the canvas and shows a focus ring and a marked edge;
  arrows move it; Enter cuts it (state shows the cut), Enter again rejoins; seven cuts by keyboard
  alone open the cube; a refused cut flashes and is said in the status line; the hint pulses on a
  fresh page and never after a tap; nothing in the console.

## Progress

- [x] `View.markEdge` and `View.neighbourEdge` in `src/view` (a third overlay, `mark`, beside
      hover and flash), then added to `View` in `src/contracts.ts`.
- [x] `src/app/keys.ts`: `keyAction` (pure, tested) and `mountKeys`.
- [x] `src/app/hint.ts`: `mountHint`.
- [x] `tests/unit/app/keys.test.ts`: 7 tests of the key map.
- [x] Browser check on a built copy in GPU Chromium (`.tmp/T07/check.mjs`, not tracked): every
      line under Checks, plus Escape, blur, Space, no scroll, no frames drawn while a mark stands,
      no hint with reduced motion or with cuts in the address, the hint on a 390 x 844 phone.
- [x] `scripts/smoke.mjs --dir .tmp/T07/dist`: PASS. `npm run check`: see the report.
- [x] Five changes to `src/view` asked for by the review and the visitor QA (below).
- [ ] The empty canvas in Playwright's WebKit after a change of size: not fixed (below).

## Decision log

- 2026-12-18: The mark is its own overlay, so the pointer's hover and the mark coexist; an edge
  with both is drawn brighter. A cut edge that has come apart has both of its lines lit.
- 2026-12-18: Shut, the arrows move over every edge on the canvas, those seen through the glass
  too, not only those with a face towards the camera as first planned. Reason: the solid does not
  turn while an edge is marked, and the edges in view of a cube never include the three at its far
  corner, so no set of seven cuts that opens it could be reached. The pointer can tap an edge
  behind the glass too. The first mark (`from` null) is always an edge in view, and a dead heat
  between two edges goes to the one in view.
- 2026-12-18: `neighbourEdge`: the nearest middle within 45 degrees of the direction; when there
  is none, the best of the rest of that half-plane (straying costs three times what distance
  does); when there is none at all, `from`. "Not in view" for `from` means not on the canvas.
  The view remembers which of a cut edge's two lines the mark last moved to, so steps on an open
  net go on from that line.
- 2026-12-18: Measured on the view's dev page, at 1280 x 800 and 390 x 500 (`.tmp/T07/reach.mjs`):
  shut, the arrows reach every edge of all nine solids. Open (Classic), every edge of seven
  solids; one edge of 90 of the truncated icosahedron at both sizes and one of 30 of the
  dodecahedron at 390 x 500 were not reached in a search plus 6,000 random steps. Known limit.
- 2026-12-18: The mark keeps its edge across `setState`; the view drops it only when the new
  solid has no such edge. `keys.ts` puts it on an edge in view again after a change of solid.
- 2026-12-18: A canvas focused by a click has no mark; the first arrow, Enter or Space brings it
  out and does nothing else. A key with Ctrl, Alt or the command key is left to the browser. A
  held arrow keeps moving; a held Enter or Space acts once.
- 2026-12-18: The hint pulses the same edge three times (450 ms lit, 350 ms not). The solid slows
  while the edge is lit and picks up again, since a marked edge stops the idle turn.
- 2026-12-18, from the code review: (1) `resize()` places the model and renders at once when a
  solid is set, since setting the size clears the drawing buffer after that frame's turn to draw;
  (2) `webglcontextlost` (default prevented) and `webglcontextrestored` (asks for a frame) are
  listened for and removed in `dispose`; (3) `TAP_MS` is 1000.
- 2026-12-18, from the visitor QA: (4) joined edges in `ViewState.blocked` are drawn at 0.4 of
  the cyan, lines and the glass's glow both; overlays are not dimmed; picking is unchanged.
  (5) The flat net is fitted to the canvas less its top 60 px and the picture is shifted down by
  30 px as the fold opens (`camera.setViewOffset`, so picking and `edgeScreenPosition` follow);
  not on a canvas under 240 px high.
- 2026-12-18: In Playwright's WebKit on this machine the canvas shows empty after its height
  changes, with or without change (1), in a phone context and a desktop one. Measured: frames go
  on being drawn, no GL error, the framebuffer is complete, and `toDataURL` read in the same
  frame holds the picture, so the drawing is there and is not shown. A reflow and a transform on
  the canvas did not bring it back. Whether Safari on Apple hardware does the same is not known.
