# Your data

Everything typemaxx knows is in the visitor's browser. They can take it out as a file, bring it back, and erase it.

## Sub-features

- `export data` downloads one JSON file with runs, weak spots, weekly notes, settings and the pasted text.
- `import data` puts such a file in place of what is there. A file without the name and version of typemaxx in it is refused, and nothing changes.
- `erase everything` asks once more in its own row. Only a second Enter or click erases, and a double click does not count as two.
- After an import or an erase, a line at the bottom of the page says so for five seconds. After an export the download is the only sign.

## How to get to it (user POV)

- On the words or the results, Escape, type `export`, `import` or `erase`, Enter. For `erase`, Enter again.
- By mouse: `menu`, then the last three actions.
- `save a copy` on the statistics page, once there is a run, downloads the same file.

## Driving it with verify.mjs

`verify.mjs your-data`. It seeds a theme, a text and a weekly note, types one run, exports, reads the file, offers a file that is no export and finds nothing changed, asks to erase and finds the run still there, confirms and finds nothing left, imports the first file, reloads, and finds the run on the statistics page and the theme on the page. It compares all five things that are stored: in the file, after the wrong file, after the erase, after the import and after the reload.

Proof: `.verify/your-data/asked-first.png`, `erased.png` and `back-again.png`.

`save a copy` is not driven here. `tests/e2e/statistics.spec.ts` covers it.

## Gotchas

- The file chooser opens only from a real key or click. Wait for `filechooser` before pressing Enter.
- The import writes every setting, also those the visitor never touched, so compare settings with `toMatchObject`.
- Files that earlier versions exported have to import too: `src/saved.test.ts` tries one of each version.
