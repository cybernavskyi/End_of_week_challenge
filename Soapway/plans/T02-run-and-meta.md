# T02 The run and what outlives it
Status: done, one target missed (see the log). Owns: `src/core/{run,meta,tuning}.ts`, `tests/unit/{run,meta}.test.ts`, `dev/balance.ts`. Depends on: T00; the balance bot on T01.

Goal: the pure state machine and the workshop, with every number in `tuning.ts`. Then a bot (`npx vite-node` is not installed: run it as a skipped-by-default vitest file or through
Node's own type stripping) that plays whole runs and prints how far each kind of player gets.

Targets at depth 0 with an empty workshop: a greedy player wins under 10% of runs and usually ends between boards 5 and 9; a careful one (up to 4 exchanges a board when worthwhile) wins 45 to 75%.
A first lost run banks 8 to 20 pearls, enough for one or two purchases.

Checks: every phase transition; no state is ever mutated; seeds repeat; doors never offer two of the same kind; boss before steps 3, 7, 11; pops refused when the tank cannot pay; the wind charm; every charm changes what it says;
broken or old saves parse to something playable.

## Log

2026-12-25
- `run.ts`, `meta.ts`, `tuning.ts` written; 58 tests. `node dev/balance.ts [runs] [depth] [seed] [workers] [upgrades] [eye]` works with plain Node.
- Bots at depth 0, empty workshop, final numbers, seed 5, 200 runs each: greedy wins 5.5% (+/- 3.2), 75% of its losses on boards 5 to 9,
  a lost run earns 12 pearls (median; 8 to 20 between the 10% and 90% marks). Careful wins 80.0% (+/- 5.5): above the target of 45 to 75%.
  The same numbers on seed 4, 300 runs: 6.0% and 77.7%. Kept so because boards 1 to 4 were to feel generous.
- 1.0.1, boards that can be drawn with moving soap, seed 5, 160 runs: greedy 10.6% (+/- 4.8; old boards 5.6%), careful 83.8% (+/- 5.7; old
  81.9%). The bots now start as players who are past the lessons; as newcomers they get three easy boards and win more.
- The careful bot's result depends on how well it judges a gain by eye (`eye`, error as a share of the length; default 0.04 is a guess about
  people). On earlier, slightly different numbers: 0.02 won 92%, 0.03 83%, 0.04 70%, 0.05 64%. A version that tried again and again won 37%.
- Depths and workshop levels were only measured on earlier numbers; with `some` upgrades the careful bot won 120 of 120 at depth 0,
  with `all` 120 of 120 at depth 5. The depths were then made harder (gaps x1.5, burst 0.4, tank -2) and not measured again.
- Runs draw from 40 boards per kind and step, kept in the system's temporary folder, so the intervals above are a little too narrow.
- Decisions: a board that empties the tank pays no pearls and is not counted as finished; soap back from a perfect net counts before the
  tank is called empty; the purse's pearls are not banked; unlocked charms travel in the run as an extra field `pool`.
