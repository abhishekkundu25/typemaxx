# Typing

The words are on the page and the first key starts the run. At the end the results replace them.

## Sub-features

- Wrong letters turn red, Backspace takes them back, correct letters take the caret's colour and cool.
- From the first key everything but the words fades out. A mouse move brings it back.
- The results show speed, accuracy, a chart and the weakest grams.
- A best with three earlier runs of its kind, or a goal reached in push, throws sparks off the line.
- The weak spots screen shows every gram, and drills the ones that are picked.
- Tab restarts. On the results Tab or Enter gives new words and R the same ones.

## How to get to it (user POV)

- Open the page and type.
- After a run: W for weak spots, T to practise them, Escape to go back.
- By mouse: the modes in the top bar, `start over` and `new words` under the words.
- `weak spots` at the top right, or in the Escape menu.

## Driving it with verify.mjs

`verify.mjs typing`. It types ten words with one mistake and one correction, reads the results, checks that one run was stored, opens weak spots and goes back to new words. Then a visitor with three slow runs types a best and gets sparks, which are gone again a moment later.

Proof: `.verify/typing/typing.png`, `results.png` and `sparks.png`, and the run in `fettle:history`.

## Gotchas

- The results ignore keys for 400 ms, because the run's last keys are still landing. Wait 450 ms before pressing one.
- A run with more misses than hits is shown but not stored.
- Typing with no delay is over 300 wpm. Fine for a drive, useless for judging what the model learned.
