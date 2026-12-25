# T10 The scene, second pass
Status: done. Owns: `src/view/**`. Depends on: T03.
Goal: `setBoard(board, false)` places without the drop; `setWater(0..2)` changes the light of the scene between the three waters; a steeper camera in portrait so the tray fills more of a phone.

## Log
- 2026-12-25: `setBoard(board, false)` places everything at once and keeps colours by pin id (the turn of the colour row
  is fixed at the last falling board); film wobble carries on. Observed: about 1.5 microseconds a call.
- `setWater(0..2)` fades over 1 s (at once before the first frame). All waters come from the theme's own colours: hues are
  turned towards dusk round the colour wheel (`turn` in `glsl.ts`), because plain mixing went grey in lagoon and meadow.
- Camera: 21 degrees off vertical when the free area is narrower than 0.72 of its height, 35 when wider than 1.12, blended between.
- While a film is pulled, `hover` is drawn as a wide ring (radius at least 38 CSS px) in the colour of the drag state; marks
  are drawn over the pins, so no pin hides them.
- Dev page: `water=0|1|2`, `finger=1`.
