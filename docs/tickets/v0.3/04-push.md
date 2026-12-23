# 04: Push rounds and results

**What to build:** the rules of push and of taking turns, and a results screen that says how it went and what comes next.

**Blocked by:** 01

**Status:** ready

- `src/core/push.ts`, pure:
  - `recentSpeed(history)`: median wpm of the last five ordinary runs (time, words, quote), or undefined.
  - `nextGoal(history)`: whole wpm, by the spec's rule, or undefined without a recent speed.
  - `outcome(session or its parts, goal)`: `{ goal, reached }` by the spec's rule.
  - `FIRST_ROUND` and `nextRound(mode, round, reached)`: the state machine of the spec, for adapt and push. Any other mode stays on focus.
- Results take `next`, what the next key brings, as a union: a fresh text, the same words, ordinary text, an easy run, weak spots, a push run, the next passage. The main "next" control says it in words.
- Results of a push run lead with the goal: reached, or by how much not, and what follows. The standing against earlier runs does not lead there. They say that the run was not learned from.
- An ordinary text inside adapt or push reads like any run. A `steady` text says that nothing stands out, once, in its own words.
- Weak spots screen: the gram in focus also says what it costs in everyday English ("about 0.4 s in every 1,000 characters"). Quick picks follow `pinpoint`'s order. When no weak spot is clear, the screen says so and still shows the grams.

- [ ] Rounds: every path of the state machine, three failed tries included
- [ ] Goals: no history, few runs, a lucky run, a reached goal, the 15% cap, drills and adapt left out
- [ ] Reached: just before and just after the marker, and a fast run with too few right letters
- [ ] Results cases in the harness: push reached, push missed with a try left, push missed for the last time, easy run, steady
- [ ] No sideways scroll at 360 px; screen-reader text carries goal and outcome
- [ ] Drive `push-results`, on the harness page until 06 lands
