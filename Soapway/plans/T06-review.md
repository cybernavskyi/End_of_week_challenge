# T06 Findings of the visitor and the reviewer
Status: done. Owns no paths; each finding is fixed by the plan that owns the code.

Visitor, 14:06, first version:

| # | Finding | Verdict |
|---|---|---|
| 1 | With a thorn in the way, a net through the optional pearl can be shorter than "the shortest" | accepted: such boards are rejected in `makeBoard` |
| 2 | A swap that settles back into the same net still costs | accepted: refunded; the marker shows where the film will land |
| 3 | Films seem to lie over thorns without bursting | accepted: stronger foot of the film, a danger ring on the water |
| 4 | A thorn bursts a film and nothing says so | accepted |
| 5 | Too little to weigh "set or search" | accepted in part: the best length so far and the last change; no ghost of it |
| 6 | Reloading gives spent soap back | accepted: saved at every burst |
| 7 | The preview does not show which film will burst | accepted |
| 8 | The pearl is not explained, the reward is one number | accepted |
| 9 | A lost board looks like a success | accepted |
| 10 | The new-run dialog offers to give up | accepted |
| 11 | A tap spends soap with no warning | accepted in part: price on hover; no second tap on touch, it would slow every burst |
| 12, 13 | Russian and Ukrainian wording | accepted |
| 14 | Small panels on large screens | accepted |
| 15 | Focus after dialogs, Tab on the title | accepted in part: the Back button is left alone |

Player, after the release: the gold net of a thorn board cannot be drawn without films bursting. Accepted, fixed in 1.0.1:
`replay` rests the soap after every film. The old unit test missed it because it used the same instant drawing.

Code reviewer, 14:17: approved, no blocker.

| # | Finding | Verdict |
|---|---|---|
| 1 | Giving up on the card of board 12 records a win as a loss | accepted |
| 2 | Leaving a board refunds every burst | accepted (visitor 6) |
| 3 | One abandoned run ends the lessons for good | accepted |
| 4 | A second tab overwrites the workshop | accepted |
| 5 | A release that never arrives leaves a film on the cursor | accepted |
| 6 | The chosen door's board waits behind the others | accepted |
| 7 | Focus lost after closing the workshop | accepted |
| 8 | Some boards miss their own `minGap` | rejected: the gap is a wish, the best of 160 tries is dealt, and more tries would make phones wait |
| 9 | No test for these paths | accepted: smoke test |
