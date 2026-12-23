# 04: Words and quotes

**What to build:** the word lists and quotes the tests draw from: clean, common first, safe to show anyone.

**Blocked by:** 01

**Status:** ready-for-agent

- English lists of 200, 1,000, 5,000 and 10,000 words by frequency, from a source whose licence allows redistribution with attribution. Each shorter list is a prefix of the longer.
- Real words only: no names, no abbreviations, no fragments such as "ll" or "didn", no subtitle noise, no slurs or sexual words. Single letters only "a" and "i" (lower case).
- Lists for JavaScript, Python and Rust: 120 to 250 keywords, built-ins, common method names and idioms each.
- 60 or more quotes across short (under 120 characters), medium (120 to 300) and long (over 300), all from works in the public domain, checked against a source text, with author and work. Straight quotes and plain hyphens only, so every character is on a US keyboard.
- A repeatable script builds the lists; the generated files are committed. Only the 200-word list and nothing else is in the first bundle.

- [ ] Unit tests: sizes, prefix rule, no duplicates, allowed characters, blocklist, quote lengths and fields
- [ ] A build shows each larger list and the quotes as separate chunks
- [ ] Sources and licences in `src/data/SOURCES.md`
