---
id: T00
title: Foundation and core
status: in progress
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

- [ ] install
- [ ] contracts
- [ ] core

## Decision log

- 2026-12-18: the orchestrator writes the core itself, before the builders start, so that the
  view and the sheet are written against working code, not against signatures alone.
