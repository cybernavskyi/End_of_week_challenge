# Unfold: architecture

Unfold is a page where a visitor cuts a polyhedron open along its edges, watches it unfold flat
into a net, and prints that net with glue tabs to build the solid in paper.

It was designed for a run with about two and a half hours of building before the weekly reset, so
it is one interaction done well, not a suite. What the operator chose is in section 1; everything
else here follows from it.

## 1. What was agreed

The seven answers of the run, which the design may not change without asking:

1. **The build**: "Unfold: paper solids". A visitor picks a solid, chooses which edges to cut,
   watches it unfold flat into a net, then prints the net with glue tabs.
2. **Size**: one thing, polished. A single core interaction, finished and verified.
3. **Platform**: phone and desktop. Touch first, also good with a mouse, and light enough to run
   cool on a phone.
4. **Look**: dark neon. Near-black ground, glowing magenta and cyan lines.
5. **Solids**: nine convex solids. The five Platonic solids and four Archimedean ones
   (cuboctahedron, icosidodecahedron, truncated icosahedron, rhombicuboctahedron). No stars.
6. **Cutting**: by hand, with shortcuts. Tap an edge to cut or rejoin it; the solid opens as soon
   as the cuts allow. Shuffle deals a random net; Classic gives a textbook one.
7. **Print**: both styles, with a switch. Plain black lines on white by default; a colour option
   prints neon-edged dark faces.

## 2. What a visitor does

1. The page opens on a cube turning slowly over a dark grid, edges glowing cyan.
2. They tap an edge. It turns magenta: it is cut. A counter says how many more cuts are needed
   (a solid with V corners needs exactly V - 1).
3. A cut that would let a piece fall off is refused: the edge flashes and stays joined.
4. At the last cut the solid opens by itself and lies flat. A slider folds it up and down by hand.
5. If the flat net lies over itself, the overlapping faces are marked and the page says this net
   cannot be cut from one sheet. Tapping a cut edge rejoins it and the solid closes again.
6. Classic and Shuffle give a finished net in one tap; Reset rejoins every edge.
7. The sheet panel shows the net as it will print: fold lines dashed, cut lines solid, glue tabs,
   and a small number on each pair of edges that meet. They choose Letter or A4, plain or neon,
   then Print or Save SVG.
8. The address holds the solid and its cuts, so a net can be sent as a link.

Added in the build-out after the first version, each with a plan of its own in `plans/`: a
gallery of nets under the Net buttons (T06); cutting from the keyboard and a hint on a first
visit (T07); feedback sounds (T08); Classic, Shuffle and gallery picks cut edge by edge before
the solid opens (T09); edges that cannot be cut at the moment drawn in a dull violet; the status line moved
under the canvas.

## 3. The model

A polyhedron's faces are the nodes of a graph and its edges the links. Cutting removes links.

- **A net** is a set of cuts after which the joined edges form a spanning tree of the faces:
  everything still in one piece, and no ring of faces left to hold it shut. That takes exactly
  V - 1 cuts (Euler: E - (F - 1) = V - 1).
- **A cut is allowed** when the faces stay connected without it (the link is not a bridge).
  So a visitor can never cut a piece off, and after V - 1 allowed cuts the result is always a net.
- **Unfolding**: pick a root face (the centre of the tree, so the hinge chains are short). Every
  other face turns about the hinge it shares with its parent by `(pi - dihedral) * progress`, and
  its transform is its parent's transform times that turn. At progress 1 every face is in the
  root's plane. Hinges deeper in the tree start a little later, so the solid opens like a flower
  rather than all at once.
- **The flat net** is the same transforms at progress 1, written in the root face's plane.
- **Overlap**: two faces of the flat net overlap when no separating axis exists between them
  (both are convex). Faces that only touch along an edge or a corner do not count.
- **Tabs**: each cut edge appears twice on the net's outline. One of the two carries a glue tab,
  on the side where it collides with nothing if there is one; both carry the same number.
- **The sheet**: the net with its tabs is turned to the angle with the smallest bounding box and
  scaled to fill the page inside a margin. The edge length in millimetres is shown.
- **Counting**: the number of ways to cut a solid open is the number of spanning trees of its
  face graph, computed exactly with Kirchhoff's matrix-tree theorem in BigInt arithmetic. Not all
  of them are free of overlap, and the page says "ways to cut", not "nets".

The solids are built from vertex coordinates alone: the faces are found as the supporting planes
of the convex hull, so adding a convex solid is adding its corners. All have edge length 1.

## 4. Structure

```
src/contracts.ts     the shared types and the interfaces between modules (frozen after T00)
src/core/            pure geometry and graph code: no DOM, no three.js, runs in Node tests
  solids.ts            the nine solids from their corners
  graph.ts             cuts, allowed cuts, trees, classic and random nets, the count
  unfold.ts            fold transforms, the flat net, overlaps
src/view/            the 3D view (three.js): the solid, glowing edges, the floor, the camera,
                     tap-an-edge picking, the unfolding animation
src/print/           tabs, page fit, the SVG sheet in both styles, print and save
src/app/             the store (solid, cuts, fold, sheet options), the address codec,
                     the controls and the wiring; and, added after the first version:
  gallery.ts           a row of nets to pick from (all of them, for the three small solids;
                       it uses src/core/shapes.ts, which says when two nets are one shape)
  perform.ts           ready-made nets are cut edge by edge, in the order scissors would
  keys.ts, hint.ts     cutting from the keyboard; one edge pulses on a first visit
  sound.ts             five short synthesized feedback sounds and their mute button
src/main.ts          boots the app
scripts/             serve.mjs (the build under /unfold/), smoke.mjs (Chromium on the GPU)
tests/unit/          vitest, Node only
```

Import rules, enforced by ESLint: `core` imports only `contracts`; `view` and `print` import
`core` and `contracts`, never each other or `app`; `app` imports all of them.

State lives in one store in `app`. The view and the sheet are both drawn from it and never hold
state of their own that the address could not rebuild, apart from the camera.

The interfaces (`View`, `Sheet`, the store's state) are in `src/contracts.ts`.

## 5. Stack, and why

| Choice | Reason |
|---|---|
| TypeScript 6, strict | The geometry is index-heavy; `noUncheckedIndexedAccess` catches the usual slip. Same toolchain as the repository's other Claude builds, so the gate knows it. |
| Vite 8, `base: './'` | The site must work from a subfolder. |
| three.js 0.187 for the view | A depth buffer is needed: a half-open solid is not convex, so sorting faces by hand goes wrong. three.js gives that, fat lines (`Line2`) for the edges and touch-friendly orbit controls without writing a renderer in the time there is. |
| No post-processing | The glow is each edge drawn twice (a wide soft line under a thin bright one, additive). It costs almost nothing on a phone, where a bloom pass would not. |
| SVG for the sheet | A net is line art with exact sizes. SVG prints at true millimetres, saves as a file a cutting machine can read, and needs no library. |
| vitest 5 | The model is pure functions with known answers (corner, edge and face counts; 11 cube nets; 384 ways to cut a cube). |
| Playwright 1.64 | The smoke test drives the production build in GPU Chromium, as the gate requires. |

No runtime dependency other than three.js. No assets, no fonts fetched, no network after load.

## 6. Look

Near-black violet ground with a faint perspective grid and a low horizon glow. Joined edges cyan,
cut edges magenta, a refused cut flashes white-hot, overlapping faces tint red. Faces are dark
glass, a little lighter on the inside than the outside so the unfolded net reads. Controls are a
bottom sheet on a phone and a side panel on a wide screen; type is the system UI font, labels
in small capitals. Motion stops for visitors who ask for reduced motion: the solid snaps open.

## 7. Checks

- Unit: counts of corners, edges and faces for all nine; every face regular and planar; the
  classic net of each solid is a net and does not overlap; an allowed cut never disconnects;
  V - 1 allowed cuts always give a net; the flat net keeps every edge length; the cube has 384
  spanning trees and 11 nets up to symmetry; the sheet fits its page; each cut edge has its number
  twice and one tab.
- Smoke (production build under `/unfold/`, GPU Chromium, desktop and phone sizes): no page error
  or request outside the folder; the canvas draws; tapping edges cuts them; Classic opens the
  solid; the sheet preview has the right number of faces; the address restores a net; Save SVG
  yields a parseable SVG.

## 8. Out of scope

Star polyhedra, nets across several pages, user-defined solids, textures on faces, a soundtrack.
(Five short feedback tones were added after the first version: `plans/T08-sound.md`.)
