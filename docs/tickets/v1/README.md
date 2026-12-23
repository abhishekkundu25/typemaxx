# Tickets: v1

Spec: [typing-trainer](../../specs/typing-trainer.md). Design: [design](../../design.md).

| # | Ticket | Blocked by | Files |
|---|---|---|---|
| 01 | Scaffold and contracts | – | config, `src/core/types.ts`, `src/settings`, `src/styles`, interface stubs |
| 02 | Type a text | 01 | `src/core/session*`, `src/core/metrics*`, `src/ui/stage/`, `harness/stage*`, `tests/e2e/stage*` |
| 03 | Learn and target weak grams | 01 | `src/core/weakness*`, `src/core/text*` |
| 04 | Words and quotes | 01 | `src/data/`, `scripts/build-words*` |
| 05 | Esc menu, themes, fonts, sound | 01 | `src/ui/menu/`, `src/ui/theme/`, `src/ui/sound/`, `harness/menu*`, `tests/e2e/menu*` |
| 06 | Results, weak spots, keyboard | 01 | `src/ui/results/`, `src/ui/insights/`, `src/ui/keyboard/`, `harness/results*`, `harness/insights*`, `tests/e2e/results*`, `tests/e2e/insights*` |
| 07 | One app | 02–06 | `src/main.ts`, `src/app*`, `tests/e2e/app*`, `scripts/bench.mjs`, **any file above for integration fixes** |
| 08 | Close-out | 07 | `README.md`, `AGENTS.md`, ticket statuses, full validation |

## Waves

1. 01 alone.
2. 02, 03, 04, 05, 06 together. Their files are disjoint. The shared types, schema, store, tokens and `package.json` are read-only for them; a needed change goes in the report.
3. 07, then 08.

## Departures from the plan

- **Repo location.** Started in a scratch folder, moved to `~/repos/fettle` at the maintainer's request before the first commit.
- **01.** The wave found that Playwright's browser build was not installed. It is a setup step in the README now.
- **02.** Keystroke timing moved from the browser tests to `npm run bench`: it failed under parallel load. The layout-read check stays a test, with the trace recorder off, because the recorder itself reads scroll positions in the page.
- **02.** Opening the menu during a run drops the run. The same words wait when it closes.
- **03, 06.** Two definitions of "worst" met at integration. Adapt could train "h" when only "th" was slow, and results could show "the" where adapt trained "th". `pinpoint` in the core replaced both.
- **03.** The first text made after a page load can take about 6 ms, over the 5 ms in the ticket; the median is 3 ms. It runs while no one is typing.
- **03.** The two timing tests moved to `npm run bench` after v1, when a slower GitHub runner failed one of them and blocked the first publish.
- **05.** Filtering dims rows that do not match instead of hiding them, except on narrow screens, so nothing jumps.
- **06.** Changes under 3% count as "no change". `h`, `button` and `createScreen` moved to `src/ui/`.
- **07.** Runs with more misses than hits are shown but neither kept nor learned. Changes in one tab reach the others.

## Validation at close

| Check | Result |
|---|---|
| Typecheck, lint | clean |
| Unit tests | 236 passed |
| Browser tests, Chromium | 101 passed |
| First-load JavaScript | 27.2 KB gzipped, budget 45. Limited by our own code: there is no framework |
| Keystroke script, 5 runs of 300 keys | p95 0.2 to 0.3 ms, budget 1. Slowest 0.5 ms, budget 8. The timer's 0.1 ms step is a large part of the reading |
| Learning, production build, simulated typist weak at six grams | all six named after three runs of 100 words, no others |
