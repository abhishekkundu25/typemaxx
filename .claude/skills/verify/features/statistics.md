# Statistics

One long line of speed over real dates. Everything below it answers to the stretch of the line that is picked.

## Sub-features

- The headline says how fast you are and were, as averages of the one plain kind you ran most in the last 90 days, or ever when that was little.
- A stretch is a week, a month, three months, all, or dragged. The figures compare it with the stretch of the same length before it, if there is one. `all` compares the first runs with the last.
- `earlier` and `later` move the stretch, and its middle and its edges can be dragged. `look closer` fills the page with it.
- Five figures: speed, accuracy, consistency, word starts, practised. A click makes one of them the line.
- Time, words and quote runs count. The other kinds are faint dots until they are switched on. `kind by kind` compares each label with itself.
- A run says everything it knows under the pointer, in the list, newest or best first, and with the arrow keys on the line.
- Five days or more without a run are a break in the line.
- `save a copy` downloads the same file as export in the menu.
- Once a week the weak spots are noted in `fettle:weeks`. No screen shows them yet.

## How to get to it (user POV)

- `statistics` in the top bar, on every screen and every width.
- `statistics` in the Escape menu. `stats`, `history` and `progress` find it too.
- Escape, `q` with vim keys on, or `back`, returns to the words.

## Driving it with verify.mjs

`verify.mjs statistics`. The past is seeded, because nine months cannot be typed. The run at its end is typed.

- **Type a run.** It is stored after the seeded ones, and `End` on the line lands on it with the speed that was stored.
- **Choose `all`, then drag over the line.** The dates and the speed change from those of all runs to those of the stretch.
- **Save a copy.** A file named `typemaxx-<date>.json` arrives.
- **Escape.** The words are back.

Proof: `.verify/statistics/three-months.png`, `stretch.png` and `phone.png`, and the run in `fettle:history`.

## Gotchas

- The page is a file of its own, loaded on the first visit. Wait for `data-screen="statistics"`, not for the click.
- Left and right move the stretch, but step from run to run while the line has the focus.
- The line draws itself in for 0.9 s. Take a picture after that.
- With fewer than 12 runs there is no line and no stretch: that is not a failure. The headline compares when one kind has five early and five late runs over at least two weeks. Without a run there is only a way to start typing.
- Dates are local, except in the name of the saved file. For a fixed picture set the clock and the time zone, as `tests/e2e/statistics.spec.ts` does.
