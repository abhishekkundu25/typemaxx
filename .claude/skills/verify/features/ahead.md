# Ahead

A mode that hides the letters right after the caret, so the typist has to have read them already.

## Sub-features

- A passage from a book, in the length that is set. The letters to come are underlined at once, and hidden from the first key on.
- `hidden letters` is `auto` or 1 to 8. Spaces do not count. Auto starts at 3, then goes by the last run with hidden letters, in any mode and also with a number set by hand: one more after a clean run, one fewer after a lost one.
- A miss, or a second without a key, shows them again, still underlined, until the word is left.
- The results say whether the typist kept up and how many words came back. On auto the main button names the next number, except in your own text.
- A rest in the menu would show the letters, so the run starts over from its first word.
- Every result, in any mode, says what starting a word takes against a letter inside one.
- These runs are stored and not learned from.
- In time, words, quote and custom the same can be switched on with `hidden letters`, which is off at first. The mode stays, the label starts with `ahead`. `show them` above the words switches it off.

## How to get to it (user POV)

- `ahead` in the top bar of a wide window, or Escape, type `ahead`, Enter. `/?mode=ahead` opens it too.
- `hidden 4` or `auto` in the menu sets the number.
- A click on `… letters hidden` above the words opens that setting.

## Driving it with verify.mjs

`verify.mjs ahead`. It clicks the mode in the menu, finds the letters marked, sets six letters, types, waits until the word is back, finishes, reads the results, and goes back to auto. Then it hides three letters in time mode, types, and shows them again with a click.

Proof: `.verify/ahead/chosen.png`, `hidden.png`, `given-back.png`, `results.png` and `in-time.png`.

## Gotchas

- The letters carry `data-veil`, `shown` or `hidden`. Hidden ones are transparent. They keep their place, so nothing moves.
- A pause in a drive of more than a second counts as a word that came back.
- `starting a word` needs eight clean starts, so very short passages do not show it.
