# T11 The proof page
Status: done (2026-12-25). Owns: `validation.html`, `src/validation/**`, `vite.config.ts` (second page). Depends on: T01.

Goal: `validation.html`, one page that runs the game's own soap and solver in the visitor's browser and shows that "shortest" is meant.
1. Published answers beside computed ones, with a small drawing of each net and the difference.
2. Small boards: the solver against every arrangement there is, tried one by one.
3. The experiment behind the game: how often soap finds the best net by itself, and how much longer it is when it does not, for 3 to 9 pins, counted live.
English only (a page for the curious); the look of the game, light, readable on a phone; linked from "How to play" and from the README.

## Log

- 2026-12-25 The page computes in a worker and fills in live. Desktop Chromium: sections 1 and 2 done after 1.1 s, 700 boards of
  section 3 in another 0.8 s. No phone was measured.
- `window.__validation = { done, failed }`: `done` turns true after section 2; `failed` counts wrong known lengths and
  numbers of pins on which the slow search disagrees. A copy built with one wrong length and a spoiled solver gave `failed: 2`.
- The slow search moved from `tests/unit/steiner.test.ts` to `src/validation/brute.ts`; the test imports it.
- The hexagon with its centre is left out: no published proof of its length that we are sure of. The hexagon is Jarnik and
  Kossler's (1934), the octagon Du, Hwang and Weng's (1987).
- Section 3 uses plain random pins, not `makeBoard`, which picks boards for their gap and would skew the count.
  First round, 9 pins: nearest first finds the best net on 72% of boards, any order on 9%.
- Bar colours #0089a0 and #d9573b pass contrast and colour-blindness checks on white; every number is also in a table.
