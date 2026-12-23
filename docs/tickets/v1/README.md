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

