---
id: T00
title: Foundation and core
status: done
owns:
  - package.json
  - package-lock.json
  - tsconfig.json
  - eslint.config.js
  - vite.config.ts
  - vitest.config.ts
  - .gitignore
  - architecture.md
  - AGENTS.md
  - CLAUDE.md
  - plans/STATE.md
  - src/contracts.ts
  - src/core/**
  - scripts/serve.mjs
  - tests/unit/foundation.test.ts
depends: []
---

# T00 Foundation and core

## Goal

The toolchain installed, the shared types written, and the geometry and graph code that every
other task calls (architecture 3) working.

## Approach

- Install first; no other builder starts before `npm install` has finished.
- `src/contracts.ts`: the types of architecture 4, frozen once the builders start. A change after
  that is a contract change recorded in this plan's decision log.
- `src/core`: solids from their corners by convex-hull faces; cuts, bridges, trees, classic and
  random nets, the spanning-tree count; fold transforms, the flat net, overlaps.

## Checks

- `npm run check` passes.
- The counts of corners, edges and faces are right for all nine solids.
- The classic net of every solid is a net with no overlap.

## Progress

- [x] install (137 packages)
- [x] contracts
- [x] core; foundation test 10 of 10, typecheck and lint clean

## Decision log

- 2026-12-18: the orchestrator writes the core itself, before the builders start, so that the
  view and the sheet are written against working code, not against signatures alone.
- 2026-12-18: T02 also owns `dev/view/**`, a dev page for the view, because the app did not exist
  when the view was built.
- 2026-12-18: `buildSheet` returns `Sheet | null` (null when the cuts are not a net); said in the
  T03 brief, not in contracts.ts, which has only the `Sheet` type.
