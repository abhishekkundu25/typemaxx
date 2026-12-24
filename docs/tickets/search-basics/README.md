# Tickets: found and understood

Spec: [search basics](../../specs/search-basics.md).

| # | Ticket | Blocked by | Files |
|---|---|---|---|
| 01 | What the site is, below the words | – | `index.html`, **`src/app.ts`**, `src/app.css`, `src/settings/link*` |
| 02 | Five pages worth reading | 01 | `learn/`, `src/learn/`, `vite.config.ts` |
| 03 | For search engines and shared links | 02 | `public/`, `src/learn/shell.ts`, `scripts/build-share-picture.mjs` |
| 04 | Fact check by somebody else | 02 | `learn/`, `index.html` |
| 05 | Drive and feature page | 02 | `.claude/skills/verify/` |
| 06 | Close-out | 03, 04, 05 | `README.md`, `AGENTS.md`, `docs/`, `package*.json`, `tests/saved/`, full validation |

## Waves

01 to 03 were built in one piece, before this list was written: they share the page frame, and splitting them would have cost more than it saved. 04 and 05 ran at the same time, on separate files. Then 06.

## Departures from the plan

- **All.** The spec and these tickets were written after 01 to 03 were built. They were then used to look for what was missing, which gave 04, 05 and half of 06.
- **01.** Going back to the top on the first key waits for the next frame. Asking for the scroll position at once cost up to 4 ms on that key.
- **01.** Tests and drives that looked for the only `h1` of the page had to name the screen's own.
- **04.** The first draft left out that Keybr accounts keep a history too, that Monkeytype makes a text from missed words, and that both have code lists. It said the sound was "recorded key by key", which it was not.
- **05.** All drives together failed once while other work loaded the machine. The output was cut off, so the reason is not known. Nine runs after that passed.

## Validation at close

| Check | Result |
|---|---|
| Typecheck, lint | clean |
| Unit tests | 441 passed, also in UTC |
| Browser tests | 210 passed |
| Drives | all eight pass |
| First load, script | 40.72 KB, was 40.04 (limit 45): links into modes, and the split of shared code |
| First load, styles | 8.04 KB, was 7.62 |
| Slowest key, two runs | 0.6 and 0.9 ms, main 0.7 and 0.5 (limit 8) |
| Opening the menu, two runs | 17.3 and 20.8 ms, main 20.0 and 17.1. Over the limit of 16 on both: a known miss, not of this change |

## The wording of the pages

The first text was correct and read like a machine. Neon, Opus 5.5 and GPT-6.3 Astra each rewrote all six pages under the same rules: same length, same facts, same links. Opus 5.6 judged them without the names, and Astra's version won because it reads like a person. The judge found 48 places where that version had changed the meaning, 21 of them serious. Those were repaired, better sentences came in from the other two, and another agent then compared the result with the checked text: 18 more points, all taken over. The last trims to size were not checked again by somebody else.
