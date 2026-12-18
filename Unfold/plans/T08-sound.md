---
id: T08
title: Feedback sounds
status: done
owns:
  - src/app/sound.ts
  - tests/unit/app/sound.test.ts
depends: [T04]
---

# T08 Feedback sounds

Build-out after the first version, by the orchestrator. The design listed sound as out of scope;
that meant a soundtrack. These are five short feedback tones, which make a cut feel like a cut on
a phone. Architecture 8 is changed to say so. Nothing that was agreed changes.

## Goal

A snip when an edge is cut, rising in pitch as the cuts approach the number that opens the solid;
a click for a rejoin; a low thud for a refused cut; a rising chord as the solid opens and a
falling one as it closes. A mute button beside the link button, remembered between visits.

## Approach

- `src/app/sound.ts`: Web Audio only, no files. The context is created at the first sound, which
  always follows a tap, a click or a key press. Muted: nothing is created and nothing plays.
- `src/main.ts` (T04) calls it from the edge-tap handler and on the store's change from "not a
  net" to "a net" and back. A net loaded from the address makes no sound: no gesture came first.
- The mute button is the third round button on the stage; its state is in `localStorage`.

## Checks

- Unit: the pitch helpers.
- Smoke: the mute button toggles and is remembered across a reload; no console error with sound
  on in headless Chromium, Firefox and WebKit.
- By ear: not possible in this run (no speaker on the build side); said in the README.

## Progress

- [x] `src/app/sound.ts`, wired in `src/main.ts`; the mute button; 2 unit tests.
- [x] Smoke: the button turns sound off, remembers it over a reload and turns it on again; no
  console error in Chromium, Firefox or WebKit with sound on.
- [x] Each sound rendered offline from the page's own code (the page's `AudioContext` swapped for
  an `OfflineAudioContext` in a scratch script) and measured: peaks between 0.06 and 0.11 of full
  scale before the level was raised by 1.6, none longer than 0.6 s, no clipping.
- [ ] By ear: nobody has listened to them.

## Decision log

- 2026-12-18: sound follows the store, not the pointer, so a cut sounds the same from a tap, a
  key or the gallery; a net loaded from the address is silent (no gesture came first).
- 2026-12-18: the refused thud was moved from 130 Hz to 196 Hz: a phone's speaker does not carry
  the lower note (assumed, not heard).
- 2026-12-18: sound is on by default, quiet, with the mute button always in sight.
