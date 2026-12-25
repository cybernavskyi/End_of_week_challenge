# Soapway: architecture

Written 2026-12-25, before any code. Week ending 25 December 2026.

## What it is

A roguelite about soap films. Pins stand on a bright tray. You pull a film of soap from one pin to another, and the
films shorten themselves as real ones do: they slide, meet in threes at 120 degrees, zip together at a pin and swap
partners when two meeting points touch. A net at rest is as short as *its own arrangement* allows, which is seldom as
short as the pins allow. Every board asks the same question: is this the shortest net, or only a comfortable one?

The mathematics is the Euclidean Steiner tree problem. The page solves each board exactly, so "perfect" means perfect.

### The seven answers this design serves

| Asked | Answer | What it decides here |
|---|---|---|
| Build | Surprise me | None of the three on offer (a remote-control layout lab, a chat as tree rings, a snowflake grower) and no variant of them |
| Size | A game with a goal | Twelve boards a run, a tank that empties, exact scoring |
| Look | Bright and playful | Solid colours, glossy candy pins, iridescent films, motion on every action. No neon |
| Device | Computer and phone alike | One gesture (drag) and one tap; portrait and landscape layouts; no large GPU cost |
| Language | English, Russian and also Ukrainian | Three complete dictionaries, picked from the browser, with a switch |
| Form | "A roguelite with meta-progression" (typed) | Runs, doors, charms, shops, a workshop that outlives the run, depths |
| Sound | Effects, on at once | Synthesized effects from the first touch, an obvious off switch, no music |

## The game

**One board.** Drag from a pin or a film to another pin or film: a new film. If both ends were already in one piece the
new film closes a ring, and a ring cannot stand: its longest *other* film bursts. So one drag is also an exchange. Tap a
film to burst it. When every pin is joined and the soap is at rest, **Set** finishes the board, the shortest net appears
in gold under yours, and the difference is the waste.

**The tank** holds spare soap, in the same unit as length. The board supplies exactly the shortest net; waste comes out
of the tank. Every burst by hand or by ring costs 0.25 as well, so looking for a better net is paid for whether or not
one exists. That is the decision on every board. Bursts can never empty the tank (they are refused when it cannot pay);
waste can, and that ends the run.

**Grades.** Waste as a share of the best: perfect under 0.3% (3 pearls, 0.75 soap back), great under 2% (2), good under
5% (1), rough above (0).

**The run.** 12 boards in three waters of four. After each board choose one of 2 doors: plain, thorns (dry discs that
burst any film touching them; +1 pearl), pearls (optional pins that pay two pearls each if joined, but their soap is waste),
a shop, or a spring (+2 soap). Shops and springs are not boards. Boards 4, 8 and 12 are bosses: more pins, thorns and
a pearl pin at once; the only door before one is the boss. A boss pays +3 pearls and a charm, one of three. Pins grow
from 3 to 9 along the run.

**Charms** (14) each change one number or show one fact: see `CharmId` in `src/contracts.ts`.

**What outlives a run.** All pearls earned in a run are banked, won or lost. The workshop sells permanent upgrades (tank,
free bursts, a head start, a third door, a purse), six of the fourteen charms, and three of the four colour themes.
Winning opens the next depth (0 to 5): bigger gaps, dearer bursts, less from springs.

**First run.** The first three boards are lessons (three pins, a square, an oblong), with one line of advice each.

## How it is put together

TypeScript, Vite, three.js, no framework.

| Folder | Holds | May import |
|---|---|---|
| `src/contracts.ts` | Types shared by all | nothing |
| `src/core/` | The soap, the exact solver, boards, the run, the workshop. Pure: no DOM, clocks or unseeded randomness | contracts |
| `src/view/` | The three.js scene | contracts, three |
| `src/app/` | Input, interface, languages, sound, saving, the solver worker | all |

- **TypeScript**: five modules are written at once by different agents against one file of types.
- **three.js**: the films are upright sheets between a tray and the camera, which wants real perspective, shadows and a
  custom iridescent shader. A flat canvas could not show a film as a film.
- **No interface framework**: about ten small panels. DOM text over the canvas stays selectable, translatable and
  readable by a screen reader.
- **Nunito** (OFL, bundled): round, and it covers Latin and Cyrillic, Ukrainian included.
- **A worker for the solver**: nine or ten pins can take a noticeable moment on a phone. The boards behind the doors are made while the
  doors are on show.

### Core modules (exact exports)

```ts
// rng.ts
export type Rng = () => number;                    // [0,1)
export function mulberry(seed: number): Rng;
export function mix(...n: number[]): number;       // hash to a uint32, for derived seeds

// net.ts
export class SoapNet implements SoapNetApi { constructor(pins: readonly Pin[], thorns: readonly Thorn[]) }

// steiner.ts
export function solve(pins: readonly Vec2[], thorns?: readonly Thorn[]): Solution | null;  // exact; null: no stable net clears the thorns

// board.ts
export function makeBoard(spec: BoardSpec): Board;           // deterministic, always returns a solvable board
export function greedyLength(pins: readonly Pin[], thorns: readonly Thorn[]): number; // shortest-link-first, then rest

// run.ts    every function returns a NEW state and never changes its argument
export const BOARDS_PER_RUN = 12, MAX_DEPTH = 5;
export function newRun(meta: Meta, seed: number, depth: number): RunState;
export function popPrice(run: RunState): number;             // cost of the next burst on this board, 0 when free
export function canPop(run: RunState): boolean;
export function chargePop(run: RunState): RunState;
export function finishBoard(run: RunState, o: { length: number; best: number; pearlsJoined: number }): RunState; // -> 'result', 'lost'
export function gradeOf(length: number, best: number): Grade;
export function next(run: RunState): RunState;               // from 'result' -> 'charm' | 'doors' | 'won'
export function takeCharm(run: RunState, index: number | null): RunState; // null: none -> 'doors' (or 'board' at the start)
export function chooseDoor(run: RunState, index: number): RunState;       // -> 'board' | 'shop' | 'spring'
export function buy(run: RunState, index: number): RunState;
export function leave(run: RunState): RunState;              // from shop or spring -> 'doors'
export function water(step: number): number;                 // 0, 1, 2

// meta.ts
export function newMeta(): Meta;
export function bankRun(meta: Meta, run: RunState): Meta;    // at 'won' or 'lost'
export function workshop(meta: Meta): WorkshopItem[];
export function purchase(meta: Meta, item: WorkshopItem): Meta; // unchanged if it cannot be bought
export function parseMeta(json: string | null): Meta;        // anything unreadable gives newMeta()
export function parseRun(json: string | null): RunState | null;
```

Thorn charm (`duck`) is applied by run.ts when it writes the `BoardSpec` of a door, so a board depends on its spec only.

### The soap (`net.ts`)

Each junction moves along the sum of the unit vectors of its films (the pull of surface tension), overdamped with a
little inertia so the net wobbles. Rules at small distances, each with hysteresis so nothing chatters:
a junction reaching a pin merges when the other two films pull less than the one it lost (|u1+u2| <= 1); two films at a
pin closer than 120 degrees zip (|u1+u2| > 1); two junctions touching swap to the pairing that pulls hardest.
A film touching a thorn bursts. A pulled film ends at the first pin or film it touches, and two films that drift
across each other join there, so no two films ever cross at rest. A junction left with two films straightens into one; with one, that film goes too.
Rest is therefore a locally shortest tree: every angle at least 120 degrees, every junction exactly 120.

### The solver (`steiner.ts`)

Smith's branch and bound over full topologies: start from three pins, insert the rest one at a time into every film,
relax each partial tree to its minimum, and drop a branch as soon as its length passes the best complete net (adding a
pin never shortens a net). Pins are inserted farthest first, and the first bound is the best of several relaxed greedy
nets. With thorns, a complete net counts only if it clears every thorn and is stable, so the answer is one a player's soap can rest in.

### The picture (`view/`)

A round-cornered tray on a pastel ground, seen from about 35 degrees off vertical. Pins are glossy candy posts; films
are upright sheets as tall as the posts with a thin-film colour that drifts; junctions carry a bead. Soap bubbles float
behind. Bursts throw droplets. Pixel ratio is capped at 2, and drops by itself when frames run long.

### Saving

`localStorage`: `soapway.meta`, `soapway.run` (written at every phase change; a reload returns to the start of the
current board), `soapway.settings`. A run's seed is shown, and `#seed=<n>` in the address starts that run.

## What must be true at the end

- The solver matches published answers (square 1 + sqrt 3, regular pentagon and hexagon, 3-4-5 Fermat point) and a
  brute-force check over all topologies for small boards.
- `SoapNet` at rest is never shorter than the solver's answer, and redrawing the solver's net, with the
  soap at rest after every film, reaches it. Boards where it does not are not dealt: thorns can make a net that rests well impossible to draw.
- Bots: a greedy player seldom finishes a run; one who tries a few exchanges usually does.
- A visitor on a phone in portrait and on a desktop can finish the lessons without reading more than one line each.
- The production build works from a subfolder, asks for nothing outside it, and says so plainly when WebGL2 is missing.
