# Push results

A push run ends with its goal: reached, or by how much not, and what the next key brings.

## Sub-features

- Reached: an easy run without a marker comes next. Missed: the same words again, three tries in all.
- Under 80% of the letters right is a miss, also ahead of the marker. The line says so.
- A push run is not learned from, shows no weak grams and offers no drill.
- After every run the main button names what comes next: ordinary text, a push to a speed, weak spots, a passage.
- The weak spots screen says what a gram costs in everyday English, and says so when nothing stands out.

## How to get to it (user POV)

- Mode `push` in the Escape menu, then finish a text. Tab or Enter goes on.
- W on the results for the weak spots.

## Driving it with verify.mjs

`verify.mjs push-results`. It opens the harness pages `results.html` and `insights.html` with fixtures, because push is not wired into the app yet. The push fixtures are typed through the real session and judged by `outcome`.

Proof: `.verify/push-results/`: `reached.png`, `missed.png`, `narrow.png`, `steady.png`, `weak-spots.png`, `nothing-stands-out.png`.

## Gotchas

- R does the same as Tab while the same words are next, so there is no repeat button.
- The rules (rounds, goal, reached) are in `src/core/push.ts` and have unit tests. The drive does not type a push.
