---
id: T04
title: App, controls and smoke test
status: planned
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

## Decision log
