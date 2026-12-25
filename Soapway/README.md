# Soapway

**Join the pins with the shortest net of soap you can find. The soap helps, but only as far as it can see.**

[![A hand pulls films of soap from pin to pin on a bright tray; the films slide together, meet in threes, and the shortest net appears in gold beneath them](docs/screenshots/soapway.gif)](https://cybernavskyi.github.io/End_of_week_challenge/soapway/)

**[Play Soapway](https://cybernavskyi.github.io/End_of_week_challenge/soapway/)** &nbsp;·&nbsp; English, Russian and
Ukrainian &nbsp;·&nbsp; part of the [End of week challenge](../README.md), week ending 25 December 2026

Pins stand on a bright tray. Pull a film of soap from one to another and it does what real soap does: it shortens itself.
Films slide, zip together at a pin, meet in threes at 120 degrees and swap partners when their meeting points touch. When
the soap comes to rest, no small change can make the net shorter. A big one often can, and that is the game.

## Playing

- **Drag** from a pin or a film to another pin or film to pull a new film. If the two were already joined, the new film
  closes a ring, a ring cannot stand, and its longest *other* film bursts. So one drag is also an exchange.
- **Tap** a film to burst it.
- **Set** the net when every pin is joined. The shortest net there is appears in gold under yours, and the difference is
  waste, which comes out of your tank. Every burst costs a little as well, so looking for a better net is paid for whether
  or not there is one. When the tank is dry the run is over.

A run is twelve boards in three waters, from three pins to nine, with a choice of doors between them: calm water, dry
thorns that burst any film touching them, pearls that are worth a detour, a shop, a spring. A boss closes each water and
leaves a charm. There are fourteen charms: some change a price, and some tell you something about the net you are looking for.

Pearls are banked whether the run is won or lost, and the workshop sells what lasts: a bigger tank, free bursts, a third
door, more charms for later runs, new colours for the tray. Winning opens the next of five depths, each with one more thing against you.

<img src="docs/screenshots/play.jpg" alt="A prickly thorn on a pink tray has just burst a film of soap, and a message says so" width="49%"> <img src="docs/screenshots/result.jpg" alt="A finished board with the shortest net in gold and three stars" width="49%">

Two more ways in from the title screen:

- **Run of the day**: the same twelve boards for everyone on that date, without workshop upgrades, and a result to copy.
- **The Bath**: a free tray. Put pins and thorns where you like, drag them while the soap follows, ask for the shortest
  net, and send the tray to someone as a link.

It plays with a mouse, a finger, or the keyboard alone (arrows, Enter, Backspace, S).

## What is behind it

The question "what is the shortest network joining these points?" is the Euclidean **Steiner tree problem**. The answer
may add meeting points of its own, always with three lines at 120 degrees. Soap films between two plates with pins solve a
version of it by themselves: surface tension shortens them until every meeting is at 120 degrees. But they stop at the first
arrangement that cannot be improved by small steps, and the number of arrangements grows very fast: ten points have over
two million full ones. Finding the best is NP-hard in general.

- **The soap** (`src/core/net.ts`) is a forest of films whose junctions move along the pull of surface tension, with a
  little inertia, solved implicitly so that no step can blow up. Arrangements change by three rules (merge at a pin, zip at a pin, swap partners),
  and films that touch join.
- **The solver** (`src/core/steiner.ts`) is exact: Smith's branch and bound over arrangements, inserting one pin at a
  time and dropping every branch already longer than the best net known. With thorns it accepts only nets that clear them and in which soap can rest.
  So "perfect" means that no shorter net exists, to within 0.3%, the tolerance of the grade.
- **The boards** (`src/core/board.ts`) are made from a seed, and kept only if the obvious net, each time joining the
  nearest pin, is clearly longer than the best, and if the best can be drawn film by
  film, with the soap sliding to rest after each one and no thorn bursting it.
- **The picture** (`src/view/`) is three.js with shaders of its own: the films' colours come from a thin-film interference
  model over a thickness that drains downwards. There are no textures, models or sound files; the sounds are synthesized.

## What was verified

All of this ran on one Windows 11 desktop with an RTX 4070, in Chromium, against the production build served from a subfolder.

- **157 unit tests**: the soap's rules, the solver against known lengths and against every arrangement of small boards,
  the board maker, the run, the workshop, saved games, the run of the day, tray links.
- **A smoke test** that plays with a real mouse and with touch at 390 x 844: first board by hand, a whole run won, a
  reload in the middle, a purchase, the Bath, the proof page, Russian and Ukrainian, and a plain message without WebGL.
- **[A proof page](https://cybernavskyi.github.io/End_of_week_challenge/soapway/validation.html)** that runs the game's own solver in your browser:
  nine lengths known without a computer agree to one part in a million, and on 52 small boards the solver matches the
  best of all 3,300 arrangements tried one by one. It also counts how often soap finds the best net by itself.
  With nine pins, joining the nearest first does so on 72 of 100 random boards, joining in any order on 9 of 100.
- **Random play** by three scripted players with a real mouse: 63 boards, 546 drags, no error and no crash.
- **A visitor pass and a code review**, each by an agent that had not written the code: 24 findings, 20 accepted, three
  accepted in part, one rejected with its reason ([plans/T06-review.md](plans/T06-review.md)). The worst was real: with a
  thorn in the way, a net through an optional pearl could be shorter than the one the game called the shortest. Such boards are no longer dealt.

**Fixed in 1.0.1**, after a player's report on the day of release: on some boards with thorns the gold net could be drawn only if
the soap stood still between two drags, because the check drew all films at once. On 64 of 232 such boards, drawing with moving soap
did not find a way. The check now lets the soap rest after every film; on 200 new boards with thorns the net could be drawn each time.

## Limits

- No real phone was used: phone play was tested in Chromium's emulation with touch input, and speed on a phone's own GPU is unknown.
- Sound was measured, not listened to. The Russian and Ukrainian texts were written and reviewed by the model, not by a native speaker.
- The balance was set with bots. A careful bot wins about four runs in five at depth 0, one that joins the nearest and never looks again about one in ten; people will differ. With most of
  the workshop bought, even the deepest runs are probably too easy.
- A film that drifts over a pin it is not tied to passes it by; real soap would catch on it. (A film *pulled* over a pin does catch.)

## Running it

Node 24.14 or later (below 25).

```bash
npm ci
npm run dev        # http://127.0.0.1:5350
npm run check      # typecheck, lint, unit tests
npm run build      # dist/
npm run smoke      # the built game in GPU Chromium, from a subfolder
```

`architecture.md` holds the design, `plans/` the work as it was divided, `AGENTS.md` how to work on it, and `dev/balance.ts` the bots.

## How it was built

The operator chose, from questions with options, a surprise, a game with a goal, a bright and playful look, computer and
phone alike, Ukrainian beside Russian and English, sound on from the start, and typed in "a roguelite with
meta-progression". Everything after that was decided and built without them, by Claude Opus 5.6 in Claude Code: a main session that wrote
the design and seven subagents.

What went wrong with the run itself:

- A subagent ran a tool that was not installed, and it was downloaded into the npm cache on the system drive, which the operator had
  ruled out. The build does not use it; it is left for the operator to delete.
- The balance bot kept its boards in the system's temp folder, 30 MB that are still there. It now keeps them inside the build's folder.
- The reviewer's first ten-minute random test printed nothing, because the test runner hides console output, and had to be repeated.

## Build cost

What the build took, from Claude Code's own records: the transcripts of the main session and its seven subagents, summed by
[`tools/build-cost.mjs`](../tools/build-cost.mjs). The run started on 25 December 2026 at 13:12 local time (UTC+4). The figures stop at
14:59, when this section was written; the full gate, the push and the check of the live site were still to come.

| | |
|---|---|
| Elapsed, wall clock | 1 h 47 min |
| Time from first to last response, summed over all agents (they ran in parallel; waiting included) | 8 h 40 min |
| Model | Claude Opus 5.6 (`claude-opus-5-6`), for the main session and every subagent |
| API responses | 364 |
| Output tokens | 839,452 |
| Input tokens: uncached / written to cache / read from cache | 770 / 3,108,598 / 75,152,475 |
| Cost at API prices | not metered |
| The account's weekly meter (all models) | 21% at the start, 24% at 14:58, two minutes before it reset |
| Allowance | what the week had left until its reset at 15:00; the operator allowed the release after it |

| Agent | API responses | Output | Cache writes | Cache reads | First to last response |
|---|---:|---:|---:|---:|---:|
| Main session (questions, design, film-crossing rule, scripts, pictures, release) | 75 | 111,294 | 476,094 | 18,113,144 | 107 min |
| Subagent: independent code review | 16 | 34,992 | 185,739 | 2,090,213 | 51 min |
| Subagent: the Bath | 31 | 88,675 | 256,900 | 6,569,812 | 48 min |
| Subagent: interface, sound, run of the day | 88 | 266,919 | 657,987 | 22,287,384 | 96 min |
| Subagent: scene and shaders | 29 | 100,751 | 651,526 | 5,060,049 | 59 min |
| Subagent: visitor QA in the browser | 46 | 36,412 | 196,957 | 6,695,202 | 42 min |
| Subagent: run, workshop, balance bots | 36 | 71,249 | 225,114 | 6,076,902 | 51 min |
| Subagent: soap, solver, boards, proof page | 43 | 129,160 | 458,281 | 8,259,769 | 66 min |

How to read these:

- **No dollar figure.** This machine keeps no record of the metered cost, and the tokens were not priced by hand.
- **Almost all input is cache reads.** Every API call re-reads the conversation so far.
- **The weekly meter is the account's**, so its three points are an upper bound if other sessions ran. The clock, not the
  allowance, ended the building: the reset came 1 h 48 min after the start.
- **Not counted:** the machine's own work (tests, browser runs, pictures) and the GitHub Actions run that deploys the site.
