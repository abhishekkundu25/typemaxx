# Typing

The words are on the page and the first key starts the run. At the end the results replace them.

## Sub-features

- Wrong letters turn red, Backspace takes them back, correct letters take the caret's colour and cool.
- From the first key the bars and the line above the words fade out. The words, the count and the live speed stay. A mouse move brings the rest back.
- The results show speed, accuracy, a chart and the weakest grams. The chart needs about two seconds of typing.
- A best with three earlier runs of its kind, or a goal reached in push, throws sparks off the line.
- The weak spots screen shows the grams that came up at least three times, the first 24 pairs and triples until more are asked for, and drills the ones that are picked.
- Tab gives new words and Shift+Enter starts the same ones over. On the results Tab or Enter does what the main button says, new words as a rule, and R gives the same ones.

## How to get to it (user POV)

- Open the page and type.
- After a run: W for weak spots, or T to practise them, when some stand out. From the weak spots Escape goes back to new words, not to the results.
- `new test` and `practise weak spots` in the Escape menu.
- By mouse: the modes in the top bar of a wide window, `start over` and `new words` under the words.
- `weak spots` at the top right, or in the Escape menu.

## Driving it with verify.mjs

`verify.mjs typing`. It types 25 words with one mistake and one correction, reads the results, checks that one run was stored and works out its speed from the length of the text and the time, opens weak spots and goes back to new words. Then a visitor with three slow runs types a best and gets sparks, which are gone again a moment later.

Proof: `.verify/typing/typing.png`, `results.png` and `sparks.png`, and the run in `fettle:history`.

## Gotchas

- The results ignore keys for 400 ms, because the run's last keys are still landing. Wait 450 ms before pressing one.
- A run with more misses than hits is shown but not stored.
- Typing with no delay is over 300 wpm. Fine for a drive, useless for judging what the model learned.
