# Custom text

A page to paste a text or code into. fettle types it back a passage at a time and remembers the place.

## Sub-features

- Counts words and passages while the text changes, and shows how the next passage reads.
- Says what was left out: emoji, characters no keyboard has, invisible ones, all after 50,000 characters.
- The same text keeps its place. An edited one starts at the beginning.
- `clear` empties the field and undo brings the text back. `remove my text` then forgets the stored one.

## How to get to it (user POV)

- Until ticket 06 lands, only on the harness page: `/harness/custom.html`, with `case`, `count` and `theme`.

## Driving it with verify.mjs

`verify.mjs custom-text`. It pastes a letter with curly quotes, a long dash and an emoji, reads what was lost, types the first passage on a real stage and finds the second one next.

Proof: `.verify/custom-text/dark.png`, `light.png` and `empty-phone.png`.

## Gotchas

- Paste needs the `clipboard-read` and `clipboard-write` permissions, given to `open`.
- In the field `0` and Backspace are ordinary keys. They act, and are shown, only while a button has the focus.
- The numbers are spoken 700 ms after the last change, in the element with the role `status`.
- The field itself takes 100,000 characters. A browser is slow with much more in one textarea.
