# 03: Pace marker

**What to build:** when a text has a `pace`, a quiet marker runs along the words at that speed from the first key.

**Blocked by:** 01

**Status:** ready

- Reads `TestText.pace` in wpm: five characters, separators included, are one word. It waits at the start, sets off with the first key, moves through letters and separators at an even speed, and stops at the end of the text.
- Moves by `transform` once a frame while running, from the letter positions already measured. No layout reads, nothing added to the keystroke path. Interpolates between letters; steps from letter to letter when `glide` is off or motion is reduced.
- On a line that is not in view it is not shown. It changes line without crossing words. It never scrolls the view: the typist's cursor does that.
- Quiet: it must not be taken for the caret, for heat or for an error, in all 18 themes and all caret styles. Try at least two designs in the harness, look at both, keep one.
- Pause, restart, resize, a new text and the end of the run all leave it in the right place or gone.
- `harness/stage.ts` takes `pace=<wpm>`.

- [ ] It is where the arithmetic says after a known time, within one letter
- [ ] It waits for the first key, stops at the end, and goes back on pause
- [ ] It follows over a line break and hides out of view
- [ ] Reduced motion and glide off: steps
- [ ] "Ordinary keys read no layout" also holds with a marker running
- [ ] No marker, no element and no frames for a text without `pace`
- [ ] Drive `pace-marker`, on the harness page until 06 lands
