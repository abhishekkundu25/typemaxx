# Push

A mode that asks for a little more than is comfortable. A marker runs along the words, and the point is to stay ahead of it.

## Sub-features

- Without a history the first text has no marker: it finds the typist's usual speed.
- The marker is 2 wpm over recent speed, or over the last goal that was reached, and never more than 15% over recent speed.
- It sets off with the first key, moves evenly through letters and spaces, leaves the view with its line and never scrolls. With smooth typing off or reduced motion it steps.
- Reached: an easy run without a marker comes next. Missed: the same words again, three tries in all.
- The goal is reached when the wpm of the run, the big number, is at least the marker's. Mistyped words count for nothing in it, so a run ahead of the marker can still be a miss. The results say so.
- A push run is stored and not learned from. The easy run is an ordinary words run and is.

## How to get to it (user POV)

- Escape, type `push`, Enter.
- On the results Tab or Enter brings what the main button says.

## Driving it with verify.mjs

`verify.mjs push`. It seeds five fast runs, so that a marker just above them ends ten words in about two seconds. It types too slowly, gets the same words again, beats the marker, finds the easy run without one, and checks what was stored.

Proof: `.verify/push/marker-ahead.png`, `missed.png` and `reached.png`.

## Gotchas

- The marker's place depends only on the time since the first key. To check a place, stop the clock with Playwright's `page.clock`, as `tests/e2e/stage.spec.ts` does.
- A marker outside the view is clipped, not hidden: use `toBeInViewport`, not `toBeVisible`.
- R does the same as Tab while the same words are next, so there is no repeat button.
- Every results state has a fixture on `/harness/results.html?case=…`.
