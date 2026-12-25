# Spec: better practice

Evidence behind this: [what makes typing practice work](../research/typing-practice.md).

## Problem Statement

fettle promises to train exactly what slows me down. Today part of that promise is noise. Adapt fills six slots even when nothing is weak: simulated typists with no weakness got six targets, and 12 to 19% of those were weak again in a second history of the same typist. It ranks by cost per occurrence, so a rare triple can beat a pair I meet in every sentence. Every adapt text is a drill, while the evidence favours ordinary text as the main dose. Nothing asks me to go faster than is comfortable. And I cannot practise my own text or code.

## Solution

- **Adapt trains only what is really weak.** A gram needs enough evidence for its length. What is left is ordered by the time it costs in everyday English. When nothing stands out, adapt says so and gives ordinary text.
- **Every second adapt text is ordinary.** Drills show a bare gram once, then real words.
- **Push** is a new mode. A marker runs along the words a little faster than my recent speed. I try to stay ahead of it and mistakes do not matter. After it comes an easy run with no marker.
- **Custom** is a new mode. I paste my own text or code and type it in passages, and fettle remembers where I was.

## User Stories

### Real weak spots
1. As a typist, I want adapt to train only grams with enough evidence, so that my time is not spent on luck.
2. As a typist, I want single letters, pairs and triples to need different amounts of evidence, so that each is trusted when it can be.
3. As a typist, I want the gram that costs me most time in everyday English first, so that practice pays off where I type.
4. As a typist with no clear weakness, I want fettle to say so, so that I trust it when it does name one.
5. As a typist with no clear weakness, I want ordinary text in adapt, so that I can keep typing.
6. As a new typist, I want "still learning" and "nothing stands out" to be different messages, so that I know whether to wait.
7. As a typist, I want results, the weak spots screen, adapt and drills to agree on what is weak, so that I am never told two things.
8. As a typist, I want a real weakness found as soon as before or nearly so, so that being careful does not make fettle slow to help.
9. As a returning typist, I want my existing model to keep working, so that I lose nothing.
10. As a programmer in adapt with a code list, I want symbols and digits that slow me down to stay eligible, so that code practice still adapts.

### Mixed text
11. As a typist in adapt, I want every second text to be ordinary, so that what I train carries over.
12. As a typist, I want to see whether a text trains weak spots or is ordinary, so that I know what I am doing.
13. As a typist, I want restarting a text to keep its turn, so that Tab does not skip the training.
14. As a typist, I want an ordinary text in adapt compared with my other ordinary runs, so that its speed means something.
15. As a typist in a drill, I want the bare gram once and then words that hold it, so that a drill feels more like typing.

### Push
16. As a typist, I want a marker a little faster than my recent speed, so that I practise just past comfortable.
17. As a typist, I want the marker to start with my first key, so that I am never behind before I begin.
18. As a typist, I want mistakes to be tolerated in a push run, so that I can go for speed.
19. As a typist, I want the marker to be quiet, so that I can read the words and not the marker.
20. As a typist who did not make it, I want the same words again, up to three times, so that I can reach the pace.
21. As a typist who made it, I want to be told so at once, and the next push to be a little faster.
22. As a typist, I want an easy run after a push, so that I settle the speed with accuracy.
23. As a typist without history, I want push to find my speed first, so that the marker is fair.
24. As a typist, I want push runs kept apart from the weakness model, so that mistakes I was invited to make do not count against me.
25. As a typist, I want the pace never far beyond my own speed, so that a lucky run does not make it impossible.
26. As a typist sensitive to motion, I want the marker to step instead of glide, so that nothing swims.

### Custom text
27. As a typist, I want to paste any text and type it, so that I practise what I really write.
28. As a programmer, I want to paste code and type its tokens, so that I practise its symbols.
29. As a typist, I want a long text cut into passages of the length I set, so that a run stays short.
30. As a typist, I want passages to end at the end of a sentence where one is near, so that they read well.
31. As a typist, I want the next run to carry on where I stopped, also tomorrow, so that I can work through a chapter.
32. As a typist, I want curly quotes, long dashes and odd spaces turned into what my keyboard has, so that I can type everything I see.
33. As a typist, I want to be told what was left out or cut, so that nothing disappears silently.
34. As a typist, I want custom runs to teach the model, so that weak spots come from my real text.
35. As a typist, I want my text to stay in my browser and to be in my export file, so that it is mine.
36. As a typist, I want "erase everything" to erase it too.
37. As a typist who picks custom without a text, I want the page to paste it into to open, so that I am not stuck.
38. As a typist, I want to change or clear my text later.

### Everywhere
39. As a typist, I want push and custom in the Escape menu and in its search, so that everything stays in one place.
40. As a keyboard user, I want every new action on a key, so that I never need the mouse.
41. As a screen-reader user, I want the goal, whether I made it, and my text's progress in words, so that I get the same information.

## Principles

- **Redesign from first principles**: adapt picks as if evidence and English had always been part of it. No second ranking beside the first.
- **Foundational thinking, model the domain**: focus and ordinary turns are one small state machine shared by adapt and push. A text says what it is for.
- **Boundary discipline**: pasted text, stored text and imported text all go through one parser.
- **Type system discipline**: a push result is one optional value, not two loose fields.
- **Separate before serialising**: each slice owns its files, its port and its own verification drive.
- **Build the lever**: one fast check per feature, that every slice and later change can run.
- **Explain the number**: the evidence thresholds come from a simulation whose result is written down.
- **Exhaust the design space**: the pace marker and the text page have no example here; try more than one design in the harness before choosing.
- **Experience first**: quiet over clever. Typing is still the page.

## Implementation Decisions

- **Shared types** change first: a text may say why it has no targets (`note`: learning, steady or ordinary) and may carry a `pace`; a weak spot has a `cost`; a run may carry how its push went.
- **Usage table**: how often each letter, pair and triple occurs per 1,000 characters of everyday English, generated by the word-list script from the same pinned sources, small enough for the first load. A gram outside it counts as rare, not as never.
- **Cost** of a weak spot is drag times usage: milliseconds lost per 1,000 characters.
- **Evidence** is judged by gram length, and against the spread that timing always has. The bar is higher the more grams compete. `pinpoint` stays the only definition of a weak spot: it finds causes by drag, drops what is not clear, and orders the rest by cost. Heat stays what it is: how hard one occurrence is.
- **Turn**: a text is asked for with a turn, focus or ordinary. In adapt an ordinary text is what words mode would give for the same settings, and its run is labelled so.
- **Rounds**: a pure function gives the next turn from the mode, the last turn and whether the pace was reached. Adapt: focus, ordinary, focus. Push: focus until reached or three tries, then ordinary, then focus. Rounds live in memory; a reload starts with focus.
- **Recent speed** is the median of the last five ordinary runs. The goal is 2 wpm above it, or 2 above the last goal that was reached, and never more than 15% over recent speed.
- **Reached** means the text was finished before the marker finished it, with at least 80% of its letters right. *Changed in 0.10: reached means that net speed, rounded as shown, is at least the goal. The goal comes from net speed, so under the old rule mistakes made it easier.*
- **The marker** is drawn by the stage from the measured letter positions, once a frame, by transform only. It reads no layout and does nothing on the keystroke path.
- **Push runs** go into history and not into the model.
- **Custom text** is stored cleaned, with the index of the word the next passage starts at. Line breaks become spaces: the session has no line breaks. Limit 50,000 characters.
- The export file keeps version 1 and gains an optional custom text, so old files still import.

## Budgets (pass or fail)

- Every row of `npm run bench` passes, and keystroke p95 and slowest key do not move by more than its 0.1 ms step.
- Keystrokes read no layout, with the marker running too.
- First-load JavaScript stays under 45 KB gzipped, the usage table included.
- Simulation, 20 typists, 20 runs of 50 words: with no planted weakness at least 80% get no target at all. With five planted ones, at least 85% of the targets are planted ones, and on average at least four are found.
- One feature's fast check takes under 20 seconds on a quiet machine.

## Testing Decisions

- Test what a caller sees: text, numbers and the visible page. No tests of private helpers.
- Core: Vitest with seeded randomness, like `weakness.test.ts` and `text.test.ts`. The simulation reuses the synthetic typist.
- UI modules: Playwright on a harness page, like `stage.spec.ts` and `results.spec.ts`. The whole app: `app.spec.ts`.
- Each feature has a drive in the verify skill that uses the real app the way a typist does and leaves a screenshot.

## Out of Scope

Line breaks and indentation in custom text, opening files, more than one custom text, a held-out comparison of trained and untrained spots, bringing spots back on later days, confused keys, rollover, accounts, sync.

## Further Notes

The research calls the case for push runs mixed and the mixing ratio a guess. Both are worth watching in real use.
