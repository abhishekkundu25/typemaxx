# Vim keys

A setting, off by default. With it on, letters move through the menu, the weak spots, the results, the statistics and your text. The typing stays as it is.

## Sub-features

- `h j k l` do what the arrows do there. Where arrows only scroll, they scroll.
- `gg` and `G` go to the first and the last row or gram, or to the top and the bottom of the page. On the line of the statistics, to its first and its last run in view.
- The menu opens ready to move. `/` starts its filter, Enter chooses and Escape leaves it, and after both letters move again. `q` does what Escape does there.
- On the weak spots `/` starts the search by letters. Backspace takes a letter back. Enter, Space, Tab or an arrow ends it, and Space picks as well. Escape gives it up and returns to where it began.
- `q` goes back from the weak spots, the statistics and your text, as Escape does with vim keys and without.
- The hints name the vim keys, and change at once when the setting is switched.

## How to get to it (user POV)

- Escape or `menu`, type `vim`, Enter, or click the row. With vim keys on it takes `/vim`.

## Driving it with verify.mjs

`verify.mjs vim-keys`.

- **Switch it on.** The hints in the open menu change.
- **`gg` and `l`.** The next theme is stored.
- **`/nord` and Enter, then `q`.** Nord is stored and the menu is closed.
- **Type a run.** The letters land in the text.
- **`l` on the results, `/th` and Space on the weak spots, `h` on the statistics.** The chart is read, th is picked, the stretch moves.
- **`/th` and Escape, then `q`.** The gram from before is back, then the words. Opened again, th is still picked.

Proof: `.verify/vim-keys/menu-moving.png`, `menu-finding.png`, `weak-spots-finding.png`, `weak-spots-moving.png` and `statistics.png`, and the menu and the search at 390 px, `menu-narrow.png` and `weak-spots-narrow.png`.

## Gotchas

- In a drive with vim keys on, press `/` before typing a wish into the menu.
- Outside the menu a hint holds both names of its key, and the stylesheet shows one. Read it with `useInnerText`.
- In the field of your text letters are letters. Outside it `j`, `k`, `gg` and `G` scroll, and with the focus nowhere a letter goes back into the field.
