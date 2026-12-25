# T01 Soap, solver, boards
Status: planned. Owns: `src/core/{geom,rng,net,steiner,board}.ts`, `tests/unit/{net,steiner,board}.test.ts`. Depends on: T00.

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
