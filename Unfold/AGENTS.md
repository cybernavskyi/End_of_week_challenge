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
npx vitest run [tests/unit/<folder>]     # unit tests, Node only (450 tests, about 1.4 s)
npm run check                            # typecheck + lint + tests: what CI runs
npm run build                            # dist/  (about 0.2 s; one 604 kB script, 158 kB gzipped)
npm run smoke                            # dist/ under /unfold/ in GPU Chromium: 52 checks, about 30 s
node scripts/smoke.mjs --engine firefox  # the same checks in Firefox or webkit (not part of the gate)
node scripts/shots.mjs [--only card|views|sheets|clip]   # the README pictures and the clip frames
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
- **A tap on an edge behind the glass reports the edge in front of it** (observed, T02). A test
  taps edges in view, or accepts the edge that was reported.
- **The view draws no frame when nothing changes** (observed): open at rest, or always with reduced
  motion. Do not wait for `frameCount()` to rise except after a change.
- **The glow of the edges is two string replacements in the three.js 0.187 `LineMaterial` shader**
  (`src/view/lines.ts`). After a three.js upgrade check that both still match: the glow would go
  hard with no error (assumed from reading the code; no upgrade was tried).
- **Random nets almost never overlap** (observed, T01: 34 of 4,500 for the truncated icosahedron,
  none of 2,100 for each other solid; for the Platonic solids none exists). A test that needs an
  overlapping net uses a fixed seed on the truncated icosahedron.
- **`countCuttings` is a bigint up to 3.75e20.** Format the bigint; `Number()` loses digits (observed).
- **A chosen control needs a selector at least as specific as `button:hover:not(:disabled)`**
  (observed: a hovered, chosen solid chip showed the hover border until T04 fixed it).
- **Playwright's WebKit for Windows shows any WebGL canvas empty once its drawing buffer has been
  resized** (observed, WebKit 27.2: a bare page that clears to one colour every frame does it too;
  Chromium and Firefox do not). So `scripts/smoke.mjs --engine webkit` skips its two checks of the
  picture after a resize. Whether Safari on Apple hardware does the same is not known.
- **The repository's gate takes about 20 minutes** with 18 builds (observed, 05:24 to 05:44 on
  2026-12-18, with other agents working beside it).
- **Backticks inside a double-quoted shell argument are run as commands** (observed: a
  `node -e "..."` edit of this file lost every backticked word and the shell tried to run two
  source files). Edit notes with an editor or a script file, never inline in the shell.
