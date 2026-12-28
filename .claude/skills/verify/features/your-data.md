# Your data

Everything typemaxx knows is in the visitor's browser. They can take it out as a file, bring it back, and erase it.

## Sub-features

- `export data` downloads one JSON file with runs, weak spots, weekly notes, settings and the pasted text.
- `import data` puts such a file in place of what is there. Any other file is refused, and nothing changes.
- `erase everything` asks once more in its own row. Only a second Enter erases.
- A line at the bottom of the page says what happened, for five seconds.

## How to get to it (user POV)

- Escape, type `export`, `import` or `erase`, Enter. For `erase`, Enter again.
- By mouse: the last three rows of the right column in the menu.
- `save a copy` on the statistics page downloads the same file.

## Driving it with verify.mjs

`verify.mjs your-data`. It types one run in the nord theme, exports, reads the file, asks to erase and finds the run still there, confirms and finds nothing left, offers a file that is no export and finds nothing changed, imports the first file, reloads, and finds the run on the statistics page and the theme on the page. After each step it compares what is stored.

Proof: `.verify/your-data/asked-first.png`, `erased.png` and `back-again.png`.

`save a copy` is not driven here. `tests/e2e/statistics.spec.ts` covers it.

## Gotchas

- The file chooser opens only from a real key or click. Wait for `filechooser` before pressing Enter.
- The import writes every setting, also those the visitor never touched, so compare settings with `toMatchObject`.
- Files that earlier versions exported have to import too: `src/saved.test.ts` tries one of each version.
