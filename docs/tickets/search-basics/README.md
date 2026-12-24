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
