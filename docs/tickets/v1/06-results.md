# 06: Results, weak spots, keyboard

**What to build:** the end of a run is the reward: a result you read in a second, a chart that shows where it went wrong, and what to train next. The weak spots screen is where you understand your typing and choose what to drill.

**Blocked by:** 01

**Status:** ready-for-agent

- Results: speed is the hero number. Then accuracy, raw, consistency, characters, time. A personal best is stated in words with the margin. The chart (inline SVG, no library) shows net speed, raw speed behind it and mistakes, with a readout on hover and arrow keys, and a text equivalent.
- Weak spots on the results: the few grams that matter now, with movement from before to after in ms or miss rate, and one clear way to train them. When a run had targets, say how those did.
- Keys, shown on screen: Tab or Enter next, R repeat, T train, W weak spots. Escape belongs to the menu. The keys must not fire from the run's last keystrokes: ignore them for the first 400 ms.
- Weak spots screen: letters on the drawn keyboard as heat; pairs and triples ranked with miss rate, pace, gap to typical, and progress since first ranked. Pick any by click or keyboard, "Practise these" starts a drill, a quick pick takes the worst five. History as a small chart of speed over runs.
- Empty and thin data states say what to do next.
- The drawn keyboard is also used live under the words: `press` must be cheap (class toggles only).

- [ ] `tests/e2e/results.spec.ts` and `insights.spec.ts` on harness pages with fixtures: rich, first run ever, personal best, no weak spots, very short run
- [ ] Unit tests for the pure parts: chart scales, personal best, movement wording
- [ ] Keyboard-only path through picking and starting a drill
- [ ] Looks right at 360, 768 and 1440 px, in Quench and in one light theme
