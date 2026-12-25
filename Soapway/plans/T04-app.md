# T04 The app
Status: done. Owns: `index.html`, `src/main.ts`, `src/app/**` (styles too). Depends on: T00; joins T01 to T03 as they land.

Goal: the whole game around the tray. Title (play, continue, workshop, depth, how to play), board HUD (tank as a bottle that drains, pearls, steps, charms, length readout, Set),
result card, doors, charm choice, shop, spring, won and lost, workshop, settings (language, sound, reduced motion), a refusal message for no WebGL2.

- Input: pointer events; drag draws, tap bursts; touch radius at least 24 px; pinch and page scroll do not fight the tray; keyboard: arrows move between pins and films, Enter starts and ends a film, Backspace bursts, S sets.
- `i18n.ts`: en, ru, uk; correct plurals; `sound.ts`: Web Audio synthesis only, unlocked by the first touch.
- `worker.ts`: `makeBoard` off the main thread, cached by spec.
- `window.__soapway`: `{ state(), meta(), net(), board(), toScreen(p), solveNow() }` for the smoke test; `solveNow` draws the best net on the current board.

Checks: a run played end to end in a real browser at 1280x800 and 390x844 in all three languages, nothing overflowing.

## Log

2026-12-25

- Files: `game.ts` (the conductor), `input.ts`, `demo.ts` (title show), `boards.ts` + `worker.ts`, `solve.ts` (plays the best net for `solveNow`), `i18n.ts`,
  `sound.ts`, `save.ts`, `icons.ts`, `dom.ts`, `ui/{hud,screens,dialogs,dialog}.ts`, `styles.css`.
- A board's result is saved the moment Set is pressed, so a reload cannot take a bad net back. A lost run is banked at that same moment.
- Giving up, or starting a new run over an unfinished one, banks the pearls as a loss and asks first.
- `#seed=<n>` starts at once unless another run is unfinished; then the title offers it. The address is cleared when that run ends.
- The drag preview ends at `net.aim(from, to)`. Only a ring closed by `draw()` or a tap is charged; films that drift together burst free.
- Between two things already joined by one film the preview stays loose, because `draw` would answer 'same'.
- Set pulses by its shadow only: a scaling button never counts as stable for Playwright.
- While not ready, Set is `aria-disabled` but still answers a press with the reason. Playwright needs `force` to press it then.
- Observed: the dev server reloads the page while other agents save files. Test against a build in your own folder.

2026-12-25, after the playtest and the code review

- A charge is remembered with the run, the length, the pieces and the films before it. If the soap settles into that same net and
  nothing else was paid for in between, the run from before the charge comes back, free bursts included.
- "Best here" counts joined nets at rest only; the difference is against the last joined net at rest.
- Every charge is saved at once, so a reload brings back the board but not the soap.
- `ending.ts`: a run dropped with its last board finished is won.
- The workshop save is read again before every bank or purchase, and when another tab writes it.
- `boards.ts` keeps the queue on the page and gives the worker one board at a time; the chosen door goes first.
- Side panels and the result card use CSS `zoom` from 880 px of height. A phone of 380 px or less has no sound button beside the
  tank (it is in the settings).
- Numbers in the texts of charms, upgrades and doors come from `tuning.ts`.
