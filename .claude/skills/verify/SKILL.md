---
name: verify
description: "Drive typemaxx, the typing trainer website, the way a typist does and prove a feature works in seconds. Use after any change to src/, before a commit, and when asked to verify, check or screenshot the app."
---

# Verify typemaxx

The surface is one web page. It is typed at, and everything else is behind Escape.

## Fast check

```sh
node .claude/skills/verify/scripts/verify.mjs <feature>...
```

It runs the type checker, the linter, the feature's unit tests and its live drive at the same time, and prints one line for each with its time. Exit code 0 means all passed. One feature takes 2 to 10 seconds, all of them together about 10. Keep a drive under 20.

| Option | Does |
|---|---|
| `--list` | names the features, one line each |
| `--all` | checks every feature; do this before a commit that touches `src/app.ts` or `src/core/types.ts` |
| `--doctor` | checks only that this checkout can be driven |

This is the check while you work. It does not replace the full one before a release: `npm run typecheck && npm run lint && npm test && npm run e2e`, then `npm run bench` with nothing else running.

## Launch

The script starts its own Vite server for this checkout on a free port and its own headless Chromium, which is muted, and stops both when it ends, also when it fails. Two checks can run side by side, in several worktrees, or in one checkout as long as they check different features: both write to `.verify/<feature>/`. A dev server of the same checkout does not disturb them, though `npm run e2e` refuses to start beside one. There is nothing to start first and nothing to tear down. Never drive a server you did not start: port 4173 or 5173 may be the user's.

Dependencies come from `npm ci`, the browser once from `npx playwright install chromium`.

## Doctor

Runs first in every check: Chromium is installed, and the server serves typemaxx. When it fails, nothing is driven. Fix what it names and run again.

## Drive

A drive is one file, `drives/<feature>.mjs`, found by its name:

```js
export default {
  about: "what a typist does here, one line",
  units: ["src/core/session"], // what Vitest filters on
  async drive({ open, words, shot, expect }) {},
};
```

- `open(path, { storage, ...context })` opens a page as a new visitor. `storage` fills typemaxx's keys: `settings`, `model`, `history`, `custom`, `weeks`. It is written once, so a reload finds what the app stored.
- `words(page)` gives the words on the test screen. Type them with `page.keyboard.type(text, { delay })`.
- `shot(page, name)` keeps a picture. `expect` is Playwright's.
- A page error or a response of 400 or more fails the drive.

Handles that hold: `#app[data-screen]` (`test`, `results`, `weak spots`, `statistics`, `your text`), `.app--typing`, `.app-about`, `.app-target`, `.app-purpose`, `.stage-marker`, `[data-veil]`, `.app-notice`, `#stage-text`, `.stage-ok`, `.stage-bad`, `.stage-caret`, `.results-standing`, the slider named `speed over time`, the dialog named `menu`, `[data-row="<setting>"]`. In the menu, type what you want and press Enter; do not count arrow presses.

## Evidence

Pictures go to `.verify/<feature>/`, which git ignores. They stay after the check; the next check of that feature replaces them. A failed drive leaves `failed.png`. Look at the pictures: a drive cannot see that something is ugly.

A proof uses the keys and clicks a typist has, shows the action and what it led to, and also checks what was stored. Seeding storage is fine for a past that would take many runs to type. Setting the state that is being proved is not.

## Feature map

[features/README.md](features/README.md) lists every feature, how a typist gets to it and what proves it. A new feature gets a drive and a page there in the same commit. `/ps-maintain-verification-skill` keeps the two honest.

## Cleanup

Nothing runs after the check. `rm -r .verify` when the pictures are no longer needed.
