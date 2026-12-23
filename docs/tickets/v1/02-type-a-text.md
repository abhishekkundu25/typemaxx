# 02: Type a text

**What to build:** given a text, I can type it. Letters mark right or wrong, the caret glides, three lines scroll, live numbers run, and the run ends by clock or by the last letter with a measured result.

**Blocked by:** 01

**Status:** ready-for-agent

Rules of the session:
- Letters past the end of a word are extras, at most 8. Space with nothing typed in the word is ignored; space inside a word skips the rest, which counts as missed.
- Backspace at the start of a word steps back only if the previous word is wrong. `word` erase clears the current word, or steps back under the same rule and clears that one.
- A text run ends when the last letter of the last word is typed correctly, or on space after the last word.
- Net speed counts characters of correct words plus their correct separators; in the unfinished last word, its correct prefix. Accuracy counts every char stroke. Consistency derives from the variation of the one-second raw speeds.

Rules of the stage:
- Input comes from a visually hidden text field through `beforeinput` (insertText, deleteContentBackward, deleteWordBackward), so dead keys, option-delete and phones work. Use the event's own timestamp. Paste and drop are ignored. Key repeat of letters is allowed.
- A key pressed anywhere while the page has no other focused field brings focus back and counts.
- Letter positions are measured once after layout (and on resize, font load or size change), never on an ordinary key. The caret moves with `transform` only.
- Words containing `text.targets` show those letters with the heat colour as a soft underline before they are typed.
- For a clock run, `more()` is called before the reader can see the end. Finished lines leave the DOM or stop costing layout.
- The live line shows time left or words done, and speed, updated at most 4 times a second. It respects `live`, `caret`, `glide`.
- Leaves Tab and Escape alone: the app owns them.

- [ ] Session tests cover each rule above, including erase across words, extras cap and both endings
- [ ] Metrics tests on hand-computed runs: perfect, with corrections, with skipped letters, under one second, empty
- [ ] `tests/e2e/stage.spec.ts` on a harness page: type a text to the end, mistakes and backspace, option-delete, line scroll, clock end, refocus on key, caret lands on the measured letter, pause ignores keys
- [ ] A Playwright check records no forced layout in ordinary keystrokes (count calls to layout-reading getters, or trace)
- [ ] Looks right at 360, 768 and 1440 px
