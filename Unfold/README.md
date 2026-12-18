# Unfold

**Cut a solid open, watch it unfold, print its net.**

[![A cube is cut edge by edge and falls open into a cross; a dodecahedron and a truncated icosahedron unfold into their nets](docs/screenshots/unfold.gif)](https://highsierralabs.github.io/End_of_week_challenge/unfold/)

**[Open Unfold](https://highsierralabs.github.io/End_of_week_challenge/unfold/)** &nbsp;·&nbsp; part of the
[End of week challenge](../README.md), week ending 18 December 2026

A polyhedron glows on a dark grid. Tap an edge and it is cut. Cut enough of them and the solid falls open into a
flat net, which the page lays out on a sheet of paper with glue tabs and prints at true size, so the solid can be
built again in card.

## What you can do

- **Cut by hand.** Tap an edge to cut it and tap it again to rejoin it. A solid with V corners opens after exactly
  V − 1 cuts: 7 for the cube, 59 for the truncated icosahedron. A cut that would let a piece fall off is refused,
  and the edges that cannot be cut at the moment turn a dull violet. From the keyboard, the arrow keys move a mark
  from edge to edge and Enter cuts.
- **Take a shortcut.** *Classic* gives the textbook net (the cube's is the Latin cross); *Shuffle* deals a random
  one. Either way the cuts run round the solid one after another, as scissors would make them, before it opens.
- **Pick from the gallery.** For the tetrahedron, the cube and the octahedron the page lists every net there is
  (2, 11 and 11), found by trying every way of cutting and keeping one of each shape. For the larger solids it
  shows a few and deals more on request. The net that is open is marked.
- **Fold it by hand.** The slider folds the open net up and down, hinge by hinge, from the middle outwards.
- **Choose from nine solids**: the five Platonic solids and four Archimedean ones (cuboctahedron,
  icosidodecahedron, truncated icosahedron, rhombicuboctahedron). The panel says how many ways each can be cut
  open: 384 for the cube, 5,184,000 for the dodecahedron.
- **Print it.** The sheet shows the net as it will print: solid cut lines, dashed fold lines, a glue tab on one of
  each pair of edges that meet, and the same small number on both. Letter or A4; plain black lines, or a neon
  style with dark faces and glowing edges. *Print* prints only the sheet, at true size; *Save SVG* gives the file.
- **Send it.** The page address holds the solid and its cuts, so a net is a link; the link button copies it.
- **Hear it.** A cut snips, at a pitch that rises as the solid nears opening, and the solid opens on a chord. The
  speaker button turns the sound off and remembers it.

| | |
|---|---|
| ![An icosahedron with five of its edges cut, glowing magenta](docs/screenshots/cutting.jpg) | ![The dodecahedron's classic net lying open on the grid, with its printable sheet in the panel](docs/screenshots/open.jpg) |
| ![The printed sheet of a truncated icosahedron, plain style](docs/screenshots/sheet-plain.png) | ![The same sheet in the neon style](docs/screenshots/sheet-neon.png) |

## How it works

Treat the faces as the nodes of a graph and the edges as its links. Cutting an edge removes a link. The solid can
lie flat exactly when the edges still joined form a *spanning tree* of the faces: everything in one piece, and no
ring of faces left to hold it shut. That is why the number of cuts is always V − 1, and why the page can refuse
exactly the cuts that would disconnect the graph and accept all others: any V − 1 allowed cuts, in any order, make a
net.

- **The solids** are built from their corner coordinates alone; the faces are found as the supporting planes of the
  convex hull.
- **Unfolding** hangs the tree from its middle face. Each face turns about the hinge it shares with its parent by
  (π − dihedral angle) × progress, and its transform is its parent's transform times that turn.
- **Overlap.** Not every spanning tree gives a net that can be cut from paper: some lie over themselves when flat.
  The page tests every pair of faces with the separating-axis test and marks such a net in red. *Classic* and
  *Shuffle* only deal nets that pass.
- **The count** of ways to cut a solid open is the number of spanning trees of its face graph, computed exactly
  with Kirchhoff's matrix-tree theorem in BigInt arithmetic. It counts cuttings, overlapping ones included, and
  counts mirror images and rotations separately: the cube's 384 cuttings are its famous 11 nets.
- **The sheet** is an SVG in millimetres: the net with its tabs is turned to the angle at which it fits the page
  largest, inside a 10 mm margin.

[architecture.md](architecture.md) has the design; [AGENTS.md](AGENTS.md) says how to work on it.

## Run it

```
npm ci
npm run dev        # http://127.0.0.1:5340
npm run check      # typecheck, lint, unit tests
npm run build      # dist/
npm run smoke      # the built site under /unfold/ in Chromium on the GPU
```

Node 24.14.1. TypeScript, Vite, three.js for the 3D view; no other runtime dependency, no assets, no network after
load.

## What was verified

- **The model, against known answers** (450 unit tests, Node): the corner, edge and face counts of all nine solids,
  every face regular and planar, the dihedral angles; that any V − 1 allowed cuts in any order make a net; that
  every fold is rigid and keeps the faces joined at their hinges; the overlap test against polygon clipping; the
  spanning-tree counts (16, 384, 384, 5,184,000, 5,184,000 and the four Archimedean ones, cross-checked through the
  dual graph); and, by listing every net, that the cube has 11, the octahedron 11 and the tetrahedron 2, none of
  them overlapping.
- **The sheet** (in the same tests): for all nine solids on both papers the drawing stays inside the margin, every
  cut edge has its number twice and one tab, and no tab of a classic net overlaps a face. Printed to PDF from
  headless Chromium, the sheet was one page of the paper's size with the cube's edge at its stated length.
- **The built site, as a visitor meets it** (`npm run smoke`, 52 checks): the production build served from a
  subfolder, in headless Chromium on the GPU, at desktop size and at phone size with touch, with reduced motion and
  with WebGL switched off; among them that Print puts the sheet alone on a page of the paper's width (the print
  window itself is stood in for). The same checks pass in Playwright's Firefox and WebKit builds on Windows,
  except the two that look at the picture after a resize in WebKit (see the limits).
- **By agents that built none of it**, twice over. Two code reviews confirmed their findings by running them: a
  canvas left blank by a resize, an address write that Safari refuses after 100 in ten seconds, the browser's own
  Print giving an empty or a stale page, a sound that could wait on a sleeping audio context and play late. Two
  passes used the page as a visitor would, at up to six screen sizes: Print below the fold on a desktop, a stage
  that changed size with every message on a phone, a slow press that did nothing, a jump when one net replaced
  another. What they found was fixed, except what is listed under the limits, and the smoke test now checks for
  the ones it can.
- **The page's own work per frame.** At phone size with Chromium's CPU slowed six times, cutting and opening
  the largest solid still drew a frame every 16.7 ms (95th percentile 16.8 ms, worst 67 ms). The graphics card was
  the build machine's, so this bounds the script, not a phone's GPU.
- **The sounds, without ears.** Each was rendered offline from the page's own code and measured: quiet (peaks
  at most a fifth of full scale), none longer than 0.6 s, no clipping.

Not verified: a sheet printed on paper and built; a real phone or tablet; Safari on Apple hardware; printing from
Chrome on Android; how the sounds sound, which nobody has heard.

## Known limits

- A net is fitted to one page. The truncated icosahedron's edge is about 16 mm on Letter, which is fiddly to glue.
- Among the six larger solids only a few random nets are shown, not all of them: the truncated icosahedron can be
  cut open in 375,291,866,372,898,816,000 ways.
- While a net folds, faces can pass through each other and through the floor; only the flat net is tested for
  overlap.
- Playwright's WebKit build for Windows shows any WebGL canvas empty once it has been resized, a bare test page
  included, so the picture after a resize could not be checked in WebKit. Whether Safari itself does this is not
  known; Chromium and Firefox do not.
- From the keyboard, one edge of the open truncated icosahedron's classic net could not be reached with the arrow
  keys in testing; closing the solid reaches it.
- The solid can be turned and zoomed (within limits) but not moved sideways, and there is no button to reset the
  view.
- A violet edge on the far side of the solid is too faint to tell from its neighbours, though the status line
  still mentions it.
- With no net open, the browser's own Print prints the page as it looks, not a sheet.
- The star polyhedra are left out, by design: nine convex solids were agreed for this build.

## How it was made

Unfold was built in one sitting by Claude Code for the End of week challenge, from seven answers the operator gave
at the start (the build, its size, the platform, the look, the solids, how cutting works, how it prints) and with
no check-ins after them. The main session, on Claude Fable 5.2, wrote the design and the geometry core and the
page's controls, and directed subagents on the same model, each working only inside its own paths from a plan in
[plans/](plans/): one tested the core against known answers, one built the 3D view, one the printed sheet, one the
gallery of nets, one the keyboard cutting and the hint. Five more built nothing: two reviewed the code, two used the
page as a visitor would, and one went over the finished build before release and found nothing to hold it. The first version was listed and
passed the repository's gate about an hour in; the rest of the sitting went on the gallery, the keyboard, the
sounds, the cutting shown edge by edge, and the fixes those five asked for.

Four things went wrong with the run itself, none with lasting effect on the build. Playwright's WebKit for
Windows blanks any WebGL canvas that is resized; a visitor pass reported that as a possible blocker for iPhones, and
about fifteen minutes went on showing that a bare test page does the same before the two checks concerned were
switched off for that engine (INC-20261218-003). The gate of the first version was run while work went on in the
same tree, so its clean-tree member was skipped; the release gate was run strict (INC-20261218-004). The session edited its working notes
with an inline shell command whose text contained backticks; the shell ran the backticked words as commands and the
notes were committed with those words missing. It was seen at once, the files were corrected and the still-local
commit amended (INC-20261218-002). A subagent left a stray empty file and a hung test run, and cleaned up both
before it reported (INC-20261218-001).

## Build cost

What the build took, from Claude Code's own records of the session: the transcripts of the main session and of every
subagent, summed by [`tools/build-cost.mjs`](../tools/build-cost.mjs). The run started on 18 December 2026 at 04:27
Pacific. These figures stop at 06:24 Pacific, when this section was written; the release commit, the release gate,
the tag, the push, the check of the live site and the closing report came after it and are not counted.

| | |
|---|---|
| Elapsed, wall clock | 1 h 57 min |
| Model time, summed over all agents (several ran in parallel) | about 3 h 56 min: 1 h 57 min of main session and 1 h 59 min of subagents |
| Model | Claude Fable 5.2 (`claude-fable-5-2`) for the main session, which wrote the design, and for all ten subagents. Fable has a limit of its own on this account; it was not reached |
| API responses | 438 |
| Output tokens | 847,683 |
| Input tokens: uncached / written to cache / read from cache | 884 / 2,379,483 / 99,423,285 |
| Cost at API prices, as metered by Claude Code | $80.66 |
| The account's weekly meter (all models) | 74% at the start, 81% when this was written |
| Allowance given | all of what was left of the week: 26 points, and 3 h 33 min to the reset. The reset, not the allowance, set the end: about 7 points were used |

| Agent | Model | API responses | Output | Cache writes | Cache reads | Ran for |
|---|---|---:|---:|---:|---:|---|
| Main session (seven questions, design, core, page, sounds, direction, release) | `claude-fable-5-2` | 186 | 278,566 | 505,015 | 64,802,551 | 04:27 to 06:24 |
| T01 tests of the geometry core | `claude-fable-5-2` | 21 | 68,580 | 164,222 | 2,566,767 | 15 min |
| T02 the 3D view | `claude-fable-5-2` | 34 | 93,474 | 207,765 | 5,209,264 | 20 min |
| T03 the printed sheet | `claude-fable-5-2` | 21 | 60,732 | 173,719 | 2,608,627 | 10 min |
| T06 the gallery of nets | `claude-fable-5-2` | 23 | 45,887 | 142,737 | 2,824,423 | 8 min |
| T07 keyboard cutting, the hint, view fixes | `claude-fable-5-2` | 29 | 74,756 | 189,137 | 4,437,067 | 16 min |
| First code review | `claude-fable-5-2` | 20 | 49,406 | 182,974 | 2,823,772 | 11 min |
| First visitor pass | `claude-fable-5-2` | 40 | 57,629 | 211,599 | 5,759,355 | 12 min |
| Second code review | `claude-fable-5-2` | 15 | 38,206 | 169,736 | 1,685,034 | 8 min |
| Second visitor pass | `claude-fable-5-2` | 31 | 43,349 | 228,570 | 4,410,713 | 10 min |
| Release regression pass | `claude-fable-5-2` | 18 | 37,098 | 204,009 | 2,295,712 | 9 min |

How to read these:

- **The dollar figure is an estimate, not a bill.** It is what Claude Code metered for the session at API prices;
  the work ran on a subscription.
- **The weekly meter is the account's**, not the build's alone, so the 7 points are an upper bound on what this
  build used if other sessions ran in those two hours.
- **How long each subagent ran** is the time Claude Code reported when it finished, not a span read from its
  transcript.
- **Not counted:** the machine's own work (the GPU, the unit and smoke test runs in three browser engines, the two
  runs of the repository's gate, ffmpeg), the GitHub Actions run that deploys the site, and everything after
  06:24 as said above.
