# Spec: fettle, a typing trainer that learns your weak spots

## Problem Statement

Typing tests such as Monkeytype tell me how fast I am, not what slows me down. The same few letter combinations trip me every time, and random words rarely make me practise them. I want a test that feels as quick and polished as the best ones, that I steer entirely from the Escape key, and that notices what I am bad at and makes me practise exactly that.

## Solution

A fast, quiet typing page. Escape opens one menu that holds everything: mode, length, word list, punctuation, numbers, theme, font, caret, sound. Every run teaches a model of my typing: how often I miss each letter, pair and triple of letters, and how slowly I type it. The `adapt` mode builds texts around my weakest grams, a weak spots screen shows them, and I can pick any of them and drill exactly those. As I improve, they cool down and the training moves on. Everything stays in my browser.

## User Stories

### Typing
1. As a typist, I want to start by just typing, so that nothing stands between me and practice.
2. As a typist, I want each key to show at once, so that the page never feels behind my fingers.
3. As a typist, I want a caret that glides, so that my eye follows it without effort.
4. As a typist, I want wrong letters marked by colour and underline, so that I see them without relying on colour.
5. As a typist, I want extra letters shown and missed letters marked, so that I understand what happened to a word.
6. As a typist, I want Backspace to fix the current word and to step back into a wrong previous word, so that I can correct myself.
7. As a typist, I want Option+Backspace and Ctrl+Backspace to clear a word, so that my editing habits work.
8. As a typist, I want three lines in view that scroll as I go, so that I can always read ahead.
9. As a typist, I want the rest of the page to fade while I type, so that I can concentrate.
10. As a typist, I want live speed and time or progress, and to hide them, so that I choose how much pressure I feel.
11. As a typist, I want Tab to restart at once, so that a bad start costs nothing.
12. As a typist who clicked elsewhere, I want the next key to bring focus back, so that I never hunt for the field.

### Tests
13. As a typist, I want timed tests of 15, 30, 60 and 120 seconds, so that I can compare runs.
14. As a typist, I want tests of 10, 25, 50 and 100 words, so that I can do a fixed amount.
15. As a typist, I want quotes in three lengths, so that I can type real sentences.
16. As a typist, I want English lists of 200, 1k, 5k and 10k words, so that I can raise the difficulty.
17. As a programmer, I want JavaScript, Python and Rust lists, so that I can practise what I type at work.
18. As a typist, I want punctuation and numbers as switches, so that I can practise them on any list.

### The menu
19. As a typist, I want Escape to open the menu from anywhere and to close it again, so that there is one key to remember.
20. As a keyboard user, I want arrows to move between settings and to change values, so that I never need the mouse.
21. As a typist, I want to type "1k", "nord" or "punct" in the menu and land on that option, so that any change takes a second.
22. As a typist, I want changes to apply at once behind the menu, so that I see what I am choosing.
23. As a typist, I want to move through themes and see each one live, so that I choose by looking.
24. As a mouse or touch user, I want every row clickable, so that the menu works for me too.
25. As a screen-reader user, I want rows, values and the filter announced, so that I can use the menu.

### Learning
26. As a typist, I want every run to teach the model, whatever the mode, so that I do not have to train it.
27. As a typist, I want slowness to count as well as mistakes, so that hesitation shows up too.
28. As a typist, I want a gram judged against my own typical speed, so that the ranking means something for me.
29. As a typist, I want one unlucky slip not to top the list, so that I trust the list.
30. As a typist, I want recent runs to count more, so that the list follows my progress.
31. As a typist, I want `adapt` to build texts from real words around my weakest grams, so that training feels like typing.
32. As a new typist, I want `adapt` to say it is still learning and to give me varied text, so that the first run is useful.
33. As a typist, I want to see which grams a text trains, so that I know what I am working on.
34. As a typist, I want a weak spots screen with letters, pairs and triples, worst first, with miss rate and speed, so that I understand my typing.
35. As a typist, I want a keyboard heat map, so that I see weak keys and fingers at a glance.
36. As a typist, I want to pick grams and drill exactly those, so that I practise what I choose.
37. As a typist, I want results to show which weak spots moved, so that practice feels worth it.

### Results and data
38. As a typist, I want speed, accuracy, raw speed, consistency and character counts, so that I can judge a run.
39. As a typist, I want a chart of speed over the run with the mistakes marked, so that I see where I slowed.
40. As a typist, I want to know when I beat my best for that kind of test, so that I have something to chase.
41. As a typist, I want keys on the results for next, repeat and train, so that my hands stay on the keyboard.
42. As a typist, I want settings, history and model kept between visits, so that progress lasts.
43. As a typist, I want to export, import and erase my data, so that it is mine.

### Look and feel
44. As a typist, I want 18 themes, dark and light, so that the page suits me and my room.
45. As a typist, I want a choice of fonts, sizes, carets and key sounds, so that it feels like my tool.
46. As a typist sensitive to motion, I want my system setting respected, so that nothing swims.

## Implementation Decisions

- TypeScript and Vite with no runtime framework. The keystroke path touches the DOM directly.
- **Domain types** are shared and fixed in one module: text, stroke, result, gram, weak spot.
- **Session** is a state machine without DOM or clock. Each input returns the exact change, and the stage patches only those nodes.
- **Letter positions** are measured once per layout, never during a keystroke, except when an extra letter changes the line.
- **Settings schema** is one table. Types, defaults, storage parser and menu derive from it.
- **Weakness model**: per gram of 1 to 3 characters inside a word, recency-weighted miss rate and pace, plus a count. Only the first attempt at a position teaches. Pauses are not pace.
- **Ranking**: expected extra time per occurrence (slowness against the typist's own typical gram of that length, plus miss rate times the cost of a miss), shrunk towards typical while evidence is thin.
- **Targets**: up to six, worst first, skipping a gram that adds nothing over one already chosen. Only grams that real words contain are eligible.
- **Texts**: a pure function of settings, library, model and a random source. Adapt draws real words weighted by the heat they contain. Drill alternates the bare gram with words that hold it.
- **Storage** is localStorage behind parsers. A bad or missing value never stops the page.
- **Screens** are one state value: test, results or weak spots. The menu lies over any of them.
- Word lists beyond the first load on demand.

## Principles

- **foundational-thinking**: domain types, schema and interfaces landed before any slice.
- **model-the-domain**: the session phase, the `Limit` and `Change` unions, one screen state, the settings table.
- **type-system-discipline**: branded `Ms` and `Gram`; settings type derived from the schema.
- **boundary-discipline**: parsers for stored settings, model, history and imported files; core has no DOM.
- **exhaust-the-design-space**: the esc menu slice prototypes two layouts and compares them before building one.
- **experience-first**: fewer modes, each finished. No accounts, no leaderboards.
- **explain-the-number**: each budget below names what limits it.
- **separate-before-serializing-shared-state**: one owner per file; each UI module has its own stylesheet.

## Budgets (pass or fail)

- Keystroke script time, input event to DOM written: p95 under 1 ms, max under 8 ms, over 300 keys on the production build.
- No forced layout during ordinary keystrokes.
- First-load JavaScript under 45 KB gzipped, fonts and on-demand lists apart.
- Adapt: in a simulation with a typist who is weak at known grams, those grams rank on top, and the generated text holds them at least 3 times as often as plain text.

## Testing Decisions

- Test what a caller sees: inputs in, text, numbers or visible page out. No tests of private helpers.
- There is no prior art in the repo; the pattern is set by the settings tests: plain Vitest beside the module, sentence-like names.
- Core modules: Vitest, deterministic through injected time and randomness. UI modules: Playwright against a harness page that mounts the module with fixtures. The whole app: Playwright on the real page.
- Accessibility floors for themes are a unit test over the theme table.

## Out of Scope

Accounts, sync, multiplayer, leaderboards, custom text, languages other than English, keyboard layouts other than US for the drawn keyboard, hosting.

## Further Notes

Word lists and theme palettes from others keep their licence and attribution in the README.
