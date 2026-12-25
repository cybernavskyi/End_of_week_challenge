# T03 The picture
Status: done. Owns: `src/view/**`, `dev/view.html`, `dev/view.ts`. Depends on: T00.

Goal: `createView(canvas: HTMLCanvasElement): ViewApi` in `src/view/scene.ts`: bright, glossy, playful, and clear enough to play on a 390 px phone.

- Tray fitted into the space the insets leave, in portrait and landscape. Camera fixed but for a slight idle sway (none with reduced motion).
- Films: upright translucent sheets with drifting thin-film colour and a bright top edge, readable against every theme; geometry updated in place each frame, no allocation per frame.
- Pins: candy posts in varied theme colours; pearl pins a pearl on a short stem; thorns dry spiky discs whose drawn radius is the true one.
- Drag film, hover ring, gold ghost net, compass mark, lonely pins bobbing, bursts (droplets, sparkles for perfect), new board drops in with a bounce.
- Four themes: lagoon (aqua, coral), sherbet (peach, pink, mint), meadow (grass, yellow), dusk (warm violet and orange; still bright, not neon).
- One soft shadow at most. Pixel ratio cap 2, stepping down when frames run long.

Checks: a dev page with a fixed net, pictures at 1280x800 and 390x844 in all themes, looked at; frame time; a dispose that leaks nothing.

## Log

- 2026-12-25: built in `src/view/`: `scene.ts` (camera, frame, bursts), `films.ts` (films, gold net), `props.ts` (pins, pearls,
  thorns, beads), `tray.ts` (ground, rim, water), `effects.ts` (particles, bubbles, marks), `glsl.ts`, `themes.ts`.
- Decision: no lights, textures or shadow pass. Every material is a small shader lit by one procedural light tent; shadows
  are soft shapes on the floor. Colours stay in display space, so a hex in `themes.ts` is what is seen.
- Decision: the bright top edge is widened in screen space (at least 3.6 CSS px plus a dark outline), so a film running
  away from the eye, whose sheet is almost edge on, still reads.
- Decision: the camera is fitted by projecting the rim, then shifted with a view offset, so uneven insets do not turn it.
- `perfect` takes its sparkles from the films of the last frame, so call it after a render of the finished net.
- With no board the tray goes and bubbles fill the scene. Reduced motion: no sway, bobbing, bow or drop; lonely pins get a halo.
- Dev page: `dev/view.html?theme=dusk&drag=ring&ghost=1&mark=1&hover=film&lonely=1&move=1&title=1&reduced=1&top=60&bottom=70`.
- Observed (RTX 4070, not a phone): render plus GPU finish about 1 ms at 1280x800 and 390x844@2, about 2 ms at 3840x2160.
- Observed: after dispose all buffers, programs and vertex arrays are gone; three keeps 4 empty textures and 3 framebuffers
  per renderer until the canvas itself is collected. Make one view per page.
