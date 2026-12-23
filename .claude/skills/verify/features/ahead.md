# Ahead

A mode that hides the letters right after the caret, so the typist has to have read them already.

## Sub-features

- A passage from a book, in the length that is set. Nothing is hidden before the first key.
- `hidden letters` is `auto` or 1 to 8. Spaces count. Auto starts at 2, hides one more after a clean run and one fewer after a lost one.
- A miss, or a second without a key, brings everything back until the word is left.
- The results say whether the typist kept up, how many words came back, and what auto does next.
- Every result, in any mode, says what starting a word takes against a letter inside one.
- These runs are stored and not learned from.

## How to get to it (user POV)

- Escape, type `ahead`, Enter. `hidden 4` or `auto` sets the number.
- A click on `… letters hidden` above the words opens that setting.

## Driving it with verify.mjs

`verify.mjs ahead`. It chooses the mode, sets six letters, types, waits until the word is back, finishes, reads the results, and goes back to auto.

Proof: `.verify/ahead/hidden.png`, `given-back.png` and `results.png`.

## Gotchas

- Hidden letters are transparent and marked `data-veiled`. They keep their place, so nothing moves.
- A pause in a drive of more than a second counts as a word that came back.
- `starting a word` needs eight clean starts, so very short passages do not show it.
