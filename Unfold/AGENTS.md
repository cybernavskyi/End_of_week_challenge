# Working on Unfold

Unfold is one challenge folder of the End of week challenge repository. Read `architecture.md`
first: section 1 is what the operator agreed and does not change; section 4 is the structure.

## Rules

- **Stay in your plan's paths.** Each file belongs to one plan (`owns:` in `plans/T*.md`). Write
  only inside the paths of the plan you were given. A defect anywhere else goes in your report,
  not in an edit.
- **`src/contracts.ts` is frozen** once the builders start. If you need a change, say so in your
  report.
- **Only the orchestrator runs git commands that write** (`add`, `commit`, `stash`, `reset`,
  `restore`, `checkout`, `clean`). Builders run none of them.
- **Nothing from another challenge's folder.** Do not link to, install from or run anything in a
  sibling folder. Reading a sibling's design is fine.
- **Do not run `npm install`** or change `package.json`: the foundation task did. If a package is
  missing, report it.
- **Test on your own copy of the build.** Never test `dist/` in place or a dev server while other
  agents work: `npx vite build --outDir .tmp/<your-task>/dist --emptyOutDir`, then
  `node scripts/serve.mjs --dir .tmp/<your-task>/dist --port <your port>`. Ports: T01 none,
  T02 5342, T03 5343, T04 5344, T05 5345, reviewers 5346 to 5349.
- **Stop what you start.** Every server, browser and test runner you start is stopped before you
  report; name any you could not stop.
- **Everything here is public.** No user-home paths, host names, network addresses, serials or
  credentials in any file.
- **Incidents go in your report.** Something that went wrong with the run itself (a tool that
  failed for no fault of your change, a process left running, work lost) is reported to the
  orchestrator, who keeps the log.
- Keep your plan file current: tick Progress, add to the Decision log with the date.
- `as const` objects, not enums; type-only imports inline (`import { type X }`); no `any`.
- `src/core` is pure: no DOM, no three.js, no clocks, no `Math.random` (pass a generator in).

## Plan files

`plans/T*.md`: front matter (`id`, `title`, `status`, `owns`, `depends`), then Goal, Approach,
Checks, Progress, Decision log. No path is owned by two plans. `plans/BACKLOG.md` lists what comes
after the first version; `plans/STATE.md` says where the run is.

## Commands

Run from this folder. Each was run before it was written here; the ones marked "not yet run" are
updated by the task that first runs them.

```
npm install                              # once, by T00 only (137 packages, about 12 s)
npx tsc --noEmit -p tsconfig.json        # typecheck everything
npx eslint <paths> --max-warnings 0      # lint your own paths while others are still writing
npx vitest run [tests/unit/<folder>]     # unit tests, Node only (the foundation test: 10 tests, under 1 s)
npm run check                            # typecheck + lint + tests: what CI runs
npm run build                            # dist/  (not yet run: T04 adds index.html)
npm run smoke                            # the built site in GPU Chromium  (not yet run: T04)
node scripts/serve.mjs --dir <built folder> --port <port>   # a build under /unfold/, from a copy
```

## Versions

Node 24.14.1, npm 11.11.0. three 0.187.0, @types/three 0.187.0, TypeScript 6.0.3, Vite 8.3.5,
vitest 5.1.0, ESLint 10.16.0, typescript-eslint 8.74.0, Playwright 1.64.1. All pinned exactly in
`package.json`.

## Gotchas

Each marked observed or assumed.

- **Shell heredocs mangle backslashes and quotes on the build machine** (observed in earlier
  runs). Write a script to a file and run it.
- **The solids are built lazily and cached** (`getSolid`). The truncated icosahedron's hull search
  takes a few milliseconds once (observed: the whole foundation test runs in under 0.3 s).
- **A random spanning tree of a large solid usually overlaps itself when laid flat** (assumed from
  the literature, not measured here). `randomCuts` retries and `classicCuts` searches the roots;
  both were observed free of overlap for all nine solids in the foundation test.
- **The dev page of the view is `dev/view/`**, owned by T02. It is not part of the build: Vite
  builds `index.html` only.
