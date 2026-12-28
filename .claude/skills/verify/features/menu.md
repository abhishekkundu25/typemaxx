# Menu

Escape opens it over the words and over the results, and closes it again. Every setting and action is in it.

## Sub-features

- Typing filters: `1k`, `nord`, `punct`. Enter chooses what is marked.
- Up and down move, left and right change. Every row works with the mouse.
- Changes are stored at once and show behind the menu. Away from the words, new ones wait until it closes.
- A mode shows only the settings it reads.
- Actions: practise weak spots, weak spots, statistics, new test, your text, feedback, credits, export, import, erase.

## How to get to it (user POV)

- Escape on the test or the results, or `menu` at the top right of every screen. On the weak spots, the statistics and your text Escape goes back, so there only the button opens it. `close` in the menu, Escape or a click on the page closes it.
- A click on a part of the line above the words opens it on that setting. `show them` and `change text` in that line do what they say instead.

## Driving it with verify.mjs

`verify.mjs menu`. It types three wishes, checks the line above the words, closes the menu, reloads and finds all three. Then it opens the menu in the middle of a run, changes the theme, waits longer than a second, and goes on typing from the same letter. The count is the same before the next key and goes on from there after it, without a jump.

Proof: `.verify/menu/menu.png`, `after-reload.png` and `after-a-rest.png`.

## Gotchas

- Escape first takes back a question, then clears a filter, then closes. Held down it counts once, and with a modifier not at all.
- `erase everything` asks once more in place: Enter twice.
- With `vim keys` on, letters move until `/`: see [vim keys](vim-keys.md).
- With the menu open the clock of a run stands still, and the next key goes on with it. Against a marker (push) or with hidden letters, in any mode, the run starts over with the same words. A setting that changes the text brings other words, except in your own text, where it is the same passage.
