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

(add as you learn, marked observed or assumed)
