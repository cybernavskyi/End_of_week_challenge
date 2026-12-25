# T01 Soap, solver, boards
Status: done (2026-12-25). Owns: `src/core/{geom,rng,net,steiner,board}.ts`, `tests/unit/{net,steiner,board}.test.ts`. Depends on: T00.

Goal: the three modules exactly as exported in `architecture.md`.

- `net.ts`: rest within about 1 s of play for a 9-pin net; a visible little overshoot; no chatter; `step` survives any dt up to 0.1.
- `steiner.ts`: exact. 9 required pins within about 150 ms on a desktop for typical boards, with or without thorns.
- `board.ts`: pins inside [-4.4, 4.4], at least 1.3 apart, spread over the tray; thorn radius 0.35 to 0.6, clear of pins by 0.45;
  thorns placed where they matter (across the unconstrained best net) while leaving a best net; pearl pins 1.0 to 2.2 from the best net. `minGap` met by trying candidates,
  best one kept if none meets it within a bounded number. Lessons: `three`, `four` (a square), `oblong` (sides about 1:1.35, so the two nets differ).
  A best net must be reachable by playing: redraw its films pin by pin or film by film on a `SoapNet` and settle.

Checks: known lengths (square of side 1: 1+sqrt3; equilateral triangle sqrt3; unit-side regular pentagon 3.8911568; regular hexagon of side 1: 5; right triangle 3-4-5 Fermat length sqrt(25+12 sqrt3));
brute force over all topologies at n = 5 and 6; rest never shorter than `solve`; 120-degree angles at rest; ring and thorn rules; 200 random draw/pop sequences without NaN or endless motion; same spec, same board.

## Log

- 2026-12-25 All five modules and 50 tests done; typecheck, lint and tests pass (three files in 6 s).
- Net: junctions move by an implicit step (weights 1/length held, tree system solved leaves first), so any `dt` is
  stable. Mass 0.0012, drag 0.017: a lone junction overshoots about 0.26 of a 3.5 move. In 4003 random situations with
  3 to 10 pins rest came after 0.6 s (median), 1.3 s (90%), 3.7 s (longest).
- Net: a junction left with two films stays until it is straight; until then the two count as one film (one `pop` event).
  A pin and a film that ends on it, or two pins already joined by one film, are refused as `same`.
- Solver: pruning uses a proven lower bound (dual of the relaxed net), not the half-converged length. Nets within 1e-6
  of each other count as equal. The early rejection of useless complete nets (thorns only) is a judgement near
  convergence, not a proof; brute force over all topologies agrees on 60 boards of 5 pins and 25 of 6 pins with thorns.
- Solver, observed on the desktop with other work running: without thorns 9 pins 1.5 ms median, 3.2 ms longest; with one or
  two thorns 9 pins 49 ms median, 244 ms longest. Proving that NO net exists can take seconds from 8 pins on, so `solve` has
  an optional third argument `limit`, and boards use it.
- Boards: about half the thorns go across the best net, the rest beside its films (all across left 4 to 6 pins with one
  possible net and no gap). The best net keeps 0.1 from every thorn. Every random board is replayed before it is returned.
- Boards: on plain boards from 6 pins on the greedy net is typically 3 to 5% longer than the best; a `minGap` of 0.05 or more
  is then usually missed and the best of 160 tries is returned.
- Extra export: `replay(pins, thorns, goal)` in `board.ts` draws a known net on fresh soap by legal draws.
- Known limit: two films may cross without joining (the rules in architecture.md have none for it).
- 2026-12-25, later: films that cross now join (`ruleCross`), so the limit above no longer holds.
- Boards: among thorns a net through a pearl pin could be shorter than `best`, because the pearl lets films bend round a
  thorn. A candidate is now rejected unless every net through any of its pearl pins is at least 0.4% longer. The last
  resort has neither thorns nor pearls. Bosses take as long as before: 9 pins, 4 thorns 0.5 s on average, 1.5 s longest.
- Net: `doomed` runs the draw on a copy of the net, so it names what `draw` bursts. A film cut by an end of the new film
  loses only one part; its id stands for either part.
