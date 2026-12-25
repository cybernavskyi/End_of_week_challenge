# Working on Soapway

Read `architecture.md` first, then the plan you were given in `plans/`. Everything here is public.

## Environment

- Node 24.14 or later, below 25. Put it first in PATH in every shell; on the machine that made this build it is in the
  repository's `.cache/node24`, the npm cache in `.cache/npm` (`npm_config_cache`) and the browsers in
  `.cache/ms-playwright` (`PLAYWRIGHT_BROWSERS_PATH`).
- Installed: three 0.187.0, @fontsource-variable/nunito 5.3.1, TypeScript 6.0.3, Vite 8.3.5, Vitest 5.1.0,
  ESLint 10.16.0, Playwright 1.64.1. Do not add dependencies.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | dev server on 127.0.0.1:5350 |
| `npm run check` | typecheck, lint, unit tests |
| `npm run build` | production build in `dist/` |
| `npm run smoke` | the built site in GPU Chromium, from a subfolder |

## Rules

- Each plan owns its paths; write only inside yours. `src/contracts.ts` belongs to the orchestrator: ask for a change
  in your report rather than making it.
- `src/core` has no DOM, clock or unseeded randomness. `src/view` never imports `src/app`. ESLint enforces both.
- Text a visitor sees comes from `src/app/i18n.ts`, in English, Russian and Ukrainian, never from other files.
- Agents run no git command that writes, start no other agents, and touch no other challenge's folder.
- Never test `dist/` in place while others build. Build to your own folder (`npx vite build --outDir .tmp/<name>`) and serve that
  on your own port. Stop every server and browser you start.
- Report anything that went wrong with the run itself (not a bug in the build) under "Incidents".

## Plans

One file per task: id, status, owned paths, dependencies, goal, checks, and a log of progress and decisions. The agent doing the task
keeps its file up to date.

## Gotchas

- Observed: `npx <name>` of a package that is not installed downloads it into the npm cache of the user's profile, whatever
  `npm_config_cache` the shell was meant to have. Run only installed tools.
- Observed: Vitest hides console output of long runs; let a fuzz or balance run write to a file in `.tmp/`.
- Observed: with thorns, an optional pearl can open a shorter way round, so `makeBoard` checks every set of pearls.
- Observed: Python on Windows writes CRLF by default; open files with `newline='\n'`, or later scripted edits miss.
- Observed: `solve` with nine pins and thorns takes up to a quarter of a second, a whole board up to 1.5 s: always in the worker.
- Observed: a net can be drawn on soap that stands still and yet not by a player, whose films slide into thorns between two
  drags. Check that a board can be played with the soap at rest after every film, never all films at once.
- Observed: `closesRing` ignores thorns, `doomed` does not, so they can disagree when a thorn blocks the drag.
- Assumed: phones are several times slower than the desktop these times come from. No real phone was measured.
