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

- **02.** The rule is not a cut in heat. It adds up the evidence from timing and from misses and compares it with what luck gives among as many grams as compete. The cap of 30 candidates is gone.
- **02.** "Still learning" lasts for 2,000 letters, not 100: before that, finding nothing says nothing. Results and weak spots had their own number for it; it is one function in the core now.
- **02.** After five runs it finds slightly fewer planted weaknesses than before (2.8 of five, was 3.2), and from ten runs on at least as many.
- **03.** The marker is clipped with its line instead of being hidden.
- **04.** The easy run says "aim for no mistakes" and is recorded as an ordinary words run, so it counts towards recent speed.
- **05.** The last passage can be about half as long as the others: a quarter less is not always possible.
- **06.** The drives for the marker and the push results became one drive through a whole push in the app.
- **06.** The drill test that expected a bare gram twice, and one results test tied to the old order, were changed to the new behaviour.
- **07.** The benchmark types in push mode now, so the marker runs while keys are timed. Its core rows use a typist with weaknesses, since one without gets no targets.

## Validation at close

| Check | Result |
|---|---|
| Typecheck, lint | clean |
| Unit tests | 360 passed |
| Browser tests, Chromium | 142 passed |
| Fast check, all five features | 6 to 7 s |
| Keystroke script, 5 runs of 300 keys, marker running | p95 0.1 to 0.2 ms, slowest 0.5 ms; main 0.2 and 0.5. The timer's 0.1 ms step is most of it |
| Frames late while typing | none in 5 runs |
| Adapt text | 3.5 to 3.8 ms, budget 5; main 3.5. Side by side it is 0.3 to 0.5 ms slower, which is the evidence check in `pinpoint`. Over 5 when other programs load the machine |
| First-load JavaScript | 36.0 KB gzipped, budget 45; main 27.6. The usage table is 3.6 of it, the rest is the new code |

Simulation on seeds the rule was not tuned with, 40 typists, 20 runs of 50 words, up to six targets:

| Typist | Before | Now |
|---|---|---|
| No weakness: targets each | 6.0 | under 0.1 |
| No weakness, uneven timing (spread 0.35): get none | not measured | 85% |
| Five weaknesses: targets that are weak again in a second history | 83% | 100% |
| Five weaknesses: found | not measured | 4.3 |
| Five other weaknesses: found | not measured | 3.5, and 4.3 after 40 runs |

The typists are synthetic. Real ones vary in more ways.
