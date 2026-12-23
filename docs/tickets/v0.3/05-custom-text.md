# 05: Custom text

**What to build:** paste a text or code, and type it passage by passage.

**Blocked by:** 01

**Status:** ready

- `src/core/custom.ts`, pure:
  - `CustomText`: the cleaned text and `at`, the index of the word the current passage starts with. `NO_CUSTOM` is the empty one.
  - `clean(raw)`: the text, and what had to be left out or cut, for the page to say. Curly quotes, long dashes, ellipses and odd spaces become what a keyboard has. Characters no keyboard types (emoji, control, zero width) go. Accented letters stay, composed. Any white space is one space. At most 50,000 characters, cut at a word.
  - `parseCustom(raw)`: the storage and import boundary. Never throws. `at` is always a real place.
  - `passage(custom, count)`: a `TestText`, which part of how many it is, and `next`, where the passage after it starts, round to 0 at the end. About `count` words, up to a quarter more or less to end where a sentence ends. No stump of a few words at the very end.
- `src/ui/custom/`: `createCustomPage({ custom, count, onUse(custom), onBack })`. A page to paste into, that says as you type how many words and passages it makes and what was left out. Keeps the place when the text did not change. Clear. Ctrl or Cmd+Enter uses it, and the key is shown. Escape still opens the menu, and Backspace in the field is only a backspace.
- Empty is a state with a design: it says what to paste and that it stays in this browser.

- [ ] Cleaning: a table of cases, code included
- [ ] Passages cover every word once, for prose, code, one long word and a text shorter than `count`
- [ ] `parseCustom` survives junk
- [ ] 50,000 characters paste without a visible wait; time it, do not assert a time
- [ ] Page works by keyboard alone, at 360, 768 and 1440 px, light and dark
- [ ] Drive `custom-text`, on the harness page until 06 lands
