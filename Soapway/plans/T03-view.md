# T03 The picture
Status: planned. Owns: `src/view/**`, `dev/view.html`, `dev/view.ts`. Depends on: T00.

Goal: `createView(canvas: HTMLCanvasElement): ViewApi` in `src/view/scene.ts`: bright, glossy, playful, and clear enough to play on a 390 px phone.

- Tray fitted into the space the insets leave, in portrait and landscape. Camera fixed but for a slight idle sway (none with reduced motion).
- Films: upright translucent sheets with drifting thin-film colour and a bright top edge, readable against every theme; geometry updated in place each frame, no allocation per frame.
- Pins: candy posts in varied theme colours; pearl pins a pearl on a short stem; thorns dry spiky discs whose drawn radius is the true one.
- Drag film, hover ring, gold ghost net, compass mark, lonely pins bobbing, bursts (droplets, sparkles for perfect), new board drops in with a bounce.
- Four themes: lagoon (aqua, coral), sherbet (peach, pink, mint), meadow (grass, yellow), dusk (warm violet and orange; still bright, not neon).
- One soft shadow at most. Pixel ratio cap 2, stepping down when frames run long.

Checks: a dev page with a fixed net, pictures at 1280x800 and 390x844 in all themes, looked at; frame time; a dispose that leaks nothing.

## Log
