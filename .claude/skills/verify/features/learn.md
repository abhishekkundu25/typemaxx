# About and the pages to read

What typemaxx is stands below the first screen. Five pages under `learn/` answer questions about typing and lead into the app.

## Sub-features

- The first screen is only the typing test. The explanation starts below it and fades from the first key.
- Typing from further down brings the words back into view.
- Each page has its own title, description and address, links to the others, and wears the visitor's theme.
- The page about creamy sounds has a field that plays the sound of the typing test.
- `/?mode=…` and `/?sound=…` open the app with any mode or sound there is. The address is cleaned at once, and the choice is kept like any other.
- Beside `about` in the bottom line: `feedback` opens a new issue, `credits` the sources, and the version, such as `v0.11`, the release notes. All three open a tab of their own.

## How to get to it (user POV)

- Scroll down on the test screen, or `about` in the bottom line of any screen.
- The links there, or an address from a search result.

## Driving it with verify.mjs

`verify.mjs learn`.

- **Click `about`.** The heading comes into view. The other three links of the bottom line lead where they should.
- **Type.** The words are back and the explanation is gone.
- **Type a run and click `about` on the results.** The heading comes into view below them, and they are still there.
- **Type in the field on the sound page.** The recording is loaded and the letters arrive.
- **Follow a page into ahead mode.** The mode is chosen, letters are hidden, and the address is clean.

Proof: `.verify/learn/about.png`, `about-on-results.png`, `sounds.png` and `into-ahead.png`.

## Gotchas

- The other screens have a heading of their own and hide the explanation until somebody clicks `about`. The next screen hides it again. Look for a class, not for `h1`.
- That a sound is really played is held by `tests/e2e/learn.spec.ts`, which counts it. The drive only sees that it was loaded.
- What the pages claim is not tested by any code. After a change, check it against the source it links.
