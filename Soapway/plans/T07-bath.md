# T07 The Bath
Status: done 2026-12-25. Owns: `src/app/bath/**`, `tests/unit/bath.test.ts`; a hook in `game.ts`, `screens.ts` and `i18n.ts` made by T04. Depends on: T04.

Goal: a free tray from the title screen. Tap empty water to add a pin (up to 10), drag a pin to move it with the soap following, switch to thorns, tap or drag off the tray to remove; draw films as in the game, bursts free.
"Show the shortest" fades the gold net in, with both lengths. Ready-made trays: square, pentagon, hexagon with centre, ladder, a triangle of ten pins, a random one, an empty one. The tray is in the address (`#bath=...`), and a button copies it.

Checks: encode and decode round trip; broken links open an empty tray; played on a phone and a desktop in a browser.

## How it is put together

| File | Holds |
|---|---|
| `index.ts` | `openBath()`: interface, address, solver worker, the frame |
| `hands.ts` | pointer and keyboard on the tray |
| `soap.ts` | a `SoapNet` whose pins come, go and move |
| `tray.ts` | limits, spacing, ready-made trays, the form of a tray in an address |
| `worker.ts`, `icons.ts`, `text.ts`, `bath.css` | the solver off the page's thread, pictures, words in en, ru, uk, style |

## Decisions

- `SoapNet` takes its pins once, so every net of the Bath has ten; those not in use are parked far off the tray as pearl pins, which count for nothing. A pin keeps its slot and so its colour.
- `SoapNet.movePin(pin, to)` was added to `src/core/net.ts` and `SoapNetApi` for this, with the orchestrator's leave. It also wakes a net at rest, which is how a thorn put on a resting film bursts it.
- A held pin comes to the finger at a limited speed in steps of 1/240 s, so that a flick cannot throw the net through itself.
- A pin put down on a film takes hold of it.
- Address: `1`, four base-36 signs per pin, `-` and four per thorn, on a grid of 1/120 unit. Things settle on that grid when let go. Places off the tray, too many things or things too close make a link broken.
- The words are in `text.ts`, not in `i18n.ts`, as the task said. Ukrainian says "шип" for a thorn, as the game does.
- No star: with five-fold symmetry the hasty net is the shortest one, or within 0.3% of it. In the triangle it is 4.5% longer, in the ladder 4.1%, in the hexagon 1.8%; a square and a pentagon have none.
- The solver gets 15 seconds, then the Bath says that this tray takes too long.
- The root is `.bath-room`: the title's button already has the class `bath`.

## Log

- 2026-12-25: built; played in GPU Chromium at 1280x800, 390x844 (touch) and 844x390 in en, ru, uk, on a page of its own and in the app.
