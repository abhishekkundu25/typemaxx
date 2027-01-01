# Custom text

A page to paste a text or code into. typemaxx types it back a passage at a time and remembers the place.

## Sub-features

- Counts words and passages while the text changes, and shows how the next passage reads.
- Says what was left out: emoji, characters no keyboard has, invisible ones, all after 50,000 characters.
- The same text keeps its place. An edited one starts at the beginning.
- What was pasted and not used is still in the field after leaving the page, until it is used, cleared or erased, or the page is reloaded or closed. It is never stored.
- Ctrl or Cmd+Enter uses the text from inside the field. Escape leaves the field for `type this`, or for `clear` when nothing in it can be typed (for `remove my text` when a text is stored), and from there or from an empty field the page.
- Tab repeats a passage. `next passage` goes on without typing it.
- Leaving without a stored text goes to words mode.
- `clear` empties the field and undo brings the text back. `remove my text` then forgets the stored one.

## How to get to it (user POV)

- `custom` in the top bar of a wide window, or `/?mode=custom`.
- Escape, type `custom`, Enter. Without a text the page opens when the menu closes.
- `your text` in the Escape menu (`paste` finds it), or `change text` above the words.

## Driving it with verify.mjs

`verify.mjs custom-text`. It chooses custom, pastes a letter with curly quotes, a long dash and an emoji, reads what was lost, leaves with Escape and finds it again, types the first passage, reloads and finds the second.

Proof: `.verify/custom-text/empty.png`, `pasted.png`, `on-the-button.png` and `second-passage.png`.

## Gotchas

- Paste needs the `clipboard-read` and `clipboard-write` permissions, given to `open`.
- In the field `0` is an ordinary key. It acts, and is shown, only while a button has the focus. With the focus nowhere a key is meant for the text.
- The numbers are spoken 700 ms after the last change, in the element with the role `status`.
- The field itself takes 100,000 characters. A browser is slow with much more in one textarea.
