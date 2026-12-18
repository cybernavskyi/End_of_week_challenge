---
id: T04
title: App, controls and smoke test
status: done
owns:
  - index.html
  - src/main.ts
  - src/app/**
  - src/styles.css
  - tests/unit/app/**
  - scripts/smoke.mjs
depends: [T00, T02, T03]
---

# T04 App, controls and smoke test

## Goal

The page itself: the store, the address, the controls and the wiring of view and sheet
(architecture 2 and 4), and the smoke test of the built site.

## Approach

- Store: `{ solidId, cuts, fold, paper, style }`. Cutting goes through `canCut`; when the cuts
  become a net the fold target goes to 1, when they stop being one it goes to 0.
- Address: `#s=<solid>&c=<cuts as a base-36 bit mask>`; written with `replaceState`, read on load
  and on `hashchange`. A bad address falls back to the closed cube.
- Controls: nine solid chips, Classic, Shuffle, Reset, the fold slider, the status line, the
  sheet panel (preview, paper, style, Print, Save SVG). A bottom sheet on a phone, a side panel on
  a wide screen. Keyboard reachable, visible focus, 44 px touch targets.
- `window.__unfold` exposes the store's state and the view's `edgeScreenPosition` for the smoke
  test only.

## Checks

- Unit: the address codec round-trips every state and rejects bad input.
- Smoke: the list in architecture 7.

## Progress

- [x] Store, address codec (5 tests), controls, the sheet panel, the link button, the wiring.
- [x] `scripts/smoke.mjs`: 45 checks on the production build under `/unfold/`: desktop, phone with
  touch, reduced motion, no WebGL. PASS in GPU Chromium; PASS also with `--engine firefox` and
  `--engine webkit` (Playwright's builds on Windows).
- [x] The gallery container and its call (T06 fills it).

## Decision log

- 2026-12-18: on a phone the status line sits under the canvas, not over it, so the flat net is
  never behind it; the canvas is watched for resizes instead of the stage.
- 2026-12-18: the paper defaults to Letter where the browser's language names a Letter country and
  to A4 elsewhere. Paper and style are not in the address.
- 2026-12-18: a link button was added beside the help button; it copies the address and says so.
- 2026-12-18, after the code review and the visitor pass (both by subagents that changed nothing):
  - the address is written 150 ms after the last change, inside try/catch: Safari throws after
    100 `replaceState` calls in 10 s (seen in Playwright's WebKit with a held arrow key). The link
    button builds its link from the store, not from the address bar;
  - the browser's own Print prints the sheet too (`beforeprint` readies it); the rule that hid
    the page in print is gone, so with no net open the page prints as it looks;
  - a passing note in the status line is dropped when the solid or the cuts change;
  - the status line is a fixed slot two lines high, so no message resizes the canvas, and the
    two longest messages were shortened to fit it on a phone;
  - the sheet's switches and its Print and Save buttons sit above the preview, so they are in
    sight on a desktop without scrolling; on a phone the opened sheet scrolls into view;
  - the solid chips answer to the up and down arrows as well; controls have
    `touch-action: manipulation`; `100vh` stands behind `100dvh`; touch targets are 44 px;
  - a phone on its side (under 500 px high, 600 px or more wide) keeps the panel beside the stage;
  - the panel takes at most half the height on a phone, and the chips show four and a half to a
    screen so the row plainly goes on;
  - edges that cannot be cut now are passed to the view as `blocked` and drawn in a dull violet (first dimmer, which a visitor pass found too like the edges seen through the glass);
  - the smoke test checks that the picture survives a resize and that Print is in sight.
- 2026-12-18, after the second review and the second visitor pass:
  - `beforeprint` always readies the sheet of the state on screen and clears a stale one;
  - Rejoin all and a solid chip stop a net that is still being cut, and the performer tells the
    controls when a show ends (`Ui.refresh`), so the status line never stays on "Cutting";
  - the edges that cannot be cut are worked out in the store (`Derived.blocked`); the status line
    mentions them only when there are some, and says "Cutting the cube." while a net is being cut;
  - the help dialog scrolls inside the screen with Close stuck to its bottom;
  - the smoke test presses Print (the print window stood in for) and looks at print media.
- 2026-12-18: the smoke test can run in Firefox and WebKit (`--engine`); the gate runs Chromium.
