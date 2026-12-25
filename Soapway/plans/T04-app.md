# T04 The app
Status: planned. Owns: `index.html`, `src/main.ts`, `src/app/**` (styles too). Depends on: T00; joins T01 to T03 as they land.

Goal: the whole game around the tray. Title (play, continue, workshop, depth, how to play), board HUD (tank as a bottle that drains, pearls, steps, charms, length readout, Set),
result card, doors, charm choice, shop, spring, won and lost, workshop, settings (language, sound, reduced motion), a refusal message for no WebGL2.

- Input: pointer events; drag draws, tap bursts; touch radius at least 24 px; pinch and page scroll do not fight the tray; keyboard: arrows move between pins and films, Enter starts and ends a film, Backspace bursts, S sets.
- `i18n.ts`: en, ru, uk; correct plurals; `sound.ts`: Web Audio synthesis only, unlocked by the first touch.
- `worker.ts`: `makeBoard` off the main thread, cached by spec.
- `window.__soapway`: `{ state(), meta(), net(), board(), toScreen(p), solveNow() }` for the smoke test; `solveNow` draws the best net on the current board.

Checks: a run played end to end in a real browser at 1280x800 and 390x844 in all three languages, nothing overflowing.

## Log
