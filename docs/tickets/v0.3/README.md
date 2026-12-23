# Tickets: v0.3, better practice

Spec: [better practice](../../specs/better-practice.md). Design: [design](../../design.md). Evidence: [research](../../research/typing-practice.md).

| # | Ticket | Blocked by | Files |
|---|---|---|---|
| 01 | Contracts and the fast check | – | `src/core/types.ts`, `src/settings/schema.ts`, `src/profile.ts`, `src/ui/menu/model*`, `.claude/skills/verify/` |
| 02 | Only real weak spots, mixed text | 01 | `src/core/weakness*`, `src/core/usage*`, `src/core/text*`, `src/data/SOURCES.md`, `scripts/build-words*` |
| 03 | Pace marker | 01 | `src/ui/stage/`, `harness/stage*`, `tests/e2e/stage*` |
| 04 | Push rounds and results | 01 | `src/core/push*`, `src/ui/results/`, `src/ui/insights/`, `harness/results*`, `harness/insights*`, `tests/e2e/results*`, `tests/e2e/insights*` |
| 05 | Custom text | 01 | `src/core/custom*`, `src/ui/custom/`, `harness/custom*`, `tests/e2e/custom*` |
| 06 | One app | 02–05 | **`src/app.ts`**, `src/app.css`, `src/library.ts`, `src/ui/menu/`, `tests/e2e/app*`, `tests/e2e/menu*`, **any file above for integration fixes** |
| 07 | Close-out | 06 | `README.md`, `AGENTS.md`, `docs/design.md`, `package.json`, ticket statuses, full validation |

Lock files: `src/core/types.ts`, `src/settings/schema.ts`, `src/profile.ts` and `package.json` change only in 01 and 07; `src/app.ts` only in 06. For 02 to 05 they are read-only, and a needed change goes in the report. Slices 02 to 05 may add their own new files `.claude/skills/verify/drives/<feature>.mjs` and `.claude/skills/verify/features/<feature>.md`, one name each, so nothing merges.

## Waves

1. 01 alone.
2. 02, 03, 04, 05 together. Their files are disjoint.
3. 06, then 07 with the full validation.

## Departures from the plan

