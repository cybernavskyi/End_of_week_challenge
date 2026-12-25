# T02 The run and what outlives it
Status: planned. Owns: `src/core/{run,meta,tuning}.ts`, `tests/unit/{run,meta}.test.ts`, `dev/balance.ts`. Depends on: T00; the balance bot on T01.

Goal: the pure state machine and the workshop, with every number in `tuning.ts`. Then a bot (`npx vite-node` is not installed: run it as a skipped-by-default vitest file or through
Node's own type stripping) that plays whole runs and prints how far each kind of player gets.

Targets at depth 0 with an empty workshop: a greedy player wins under 10% of runs and usually ends between boards 5 and 9; a careful one (up to 4 exchanges a board when worthwhile) wins 45 to 75%.
A first lost run banks 8 to 20 pearls, enough for one or two purchases.

Checks: every phase transition; no state is ever mutated; seeds repeat; doors never offer two of the same kind; boss before steps 3, 7, 11; pops refused when the tank cannot pay; the wind charm; every charm changes what it says;
broken or old saves parse to something playable.

## Log
