# Menu

Escape opens it from any screen and closes it again. Every setting and action is in it.

## Sub-features

- Typing filters: `1k`, `nord`, `punct`. Enter chooses what is marked.
- Up and down move, left and right change. Every row works with the mouse.
- Changes show behind the menu at once and are stored.
- A mode shows only the settings it reads.
- Actions: practise weak spots, weak spots, statistics, new test, your text, feedback, credits, export, import, erase.

## How to get to it (user POV)

- Escape on any screen, or `menu` at the top right. `close` in the menu, Escape or a click on the page closes it.
- A click on a part of the line above the words opens it on that setting.

## Driving it with verify.mjs

`verify.mjs menu`. It types three wishes, checks the line above the words, closes the menu, reloads and finds all three.

Proof: `.verify/menu/menu.png` and `after-reload.png`.

## Gotchas

- Escape first clears a filter, then closes.
- `erase everything` asks once more in place: Enter twice.
- With `vim keys` on, letters move until `/`: see [vim keys](vim-keys.md).
- With the menu open a run is dropped, and the same words wait.
