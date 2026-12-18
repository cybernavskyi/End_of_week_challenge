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

Filled in by T00 as each command is first run.

## Versions

Filled in by T00 from the installed packages.

## Gotchas

Each marked observed or assumed.
