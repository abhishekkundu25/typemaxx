# Ahead

A mode that hides the letters right after the caret, so the typist has to have read them already.

## Sub-features

- A passage from a book, in the length that is set. The letters to come are underlined at once, and hidden from the first key on.
- `hidden letters` is `auto` or 1 to 8. Spaces do not count. Auto starts at 3, hides one more after a clean run and one fewer after a lost one.
- A miss, or a second without a key, shows them again, still underlined, until the word is left.
- The results say whether the typist kept up, how many words came back, and what auto does next.
- Every result, in any mode, says what starting a word takes against a letter inside one.
- These runs are stored and not learned from.
- In time, words, quote and custom the same can be switched on with `hidden letters`, which is off at first. The mode stays, the label starts with `ahead`. `show them` above the words switches it off.

## How to get to it (user POV)

- Escape, type `ahead`, Enter. `hidden 4` or `auto` sets the number.
- A click on `… letters hidden` above the words opens that setting.

## Driving it with verify.mjs

`verify.mjs ahead`. It clicks the mode in the menu, finds the letters marked, sets six letters, types, waits until the word is back, finishes, reads the results, and goes back to auto.

Proof: `.verify/ahead/chosen.png`, `hidden.png`, `given-back.png` and `results.png`.

## Gotchas

- The letters carry `data-veil`, `shown` or `hidden`. Hidden ones are transparent. They keep their place, so nothing moves.
- A pause in a drive of more than a second counts as a word that came back.
- `starting a word` needs eight clean starts, so very short passages do not show it.
