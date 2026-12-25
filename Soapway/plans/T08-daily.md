# T08 Run of the day
Status: done. Owns: `src/app/daily.ts`, `tests/unit/daily.test.ts`; hooks in T04's files. Depends on: T04.

Goal: a button on the title screen starts a run whose seed is the UTC date, at depth 0, with the workshop's upgrades left out so that everyone plays the same run.
Its end screen offers a result to copy: name, date, boards, one mark per board, link. The title shows today's best. Pearls are banked as usual.

Checks: same date, same doors and boards; the text is right in all three languages; nothing breaks across midnight.

## Log

2026-12-25

- `daily.ts` is pure (date, seed, best, text, reading the save). `game.ts` keeps the marks, one per board.
- The seed is the date as a number (20261225), out of reach of ordinary six-digit runs.
- `newRun` gets a new Meta with `bestStep` 12, else the run of the day would begin with the three lessons.
- Its own slot, `soapway.daily`: the unfinished run with its marks, and the best of the day. An ordinary unfinished run is not touched.
- A run belongs to the day it began on, also when it ends after midnight. One left unfinished on an earlier day is banked when the next day's run starts.
- Best: boards first, then stars. It may be played again; every time pays its pearls.
- Lessons end once a third board was ever finished (`meta.bestStep`), in whichever kind of run.
- The text uses plain characters (★ ● ○ · ×). The link is the page address without query or hash.
- "How to play" became a round button in the corner of the title, to make room for the day and the Bath.
