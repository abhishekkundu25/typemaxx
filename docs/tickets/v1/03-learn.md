# 03: Learn and target weak grams

**What to build:** after a run the model knows which letters, pairs and triples are slow or missed for me, ranks them believably, and builds adapt and drill texts that make me practise them.

**Blocked by:** 01

**Status:** ready-for-agent

- `learn`: only the first char stroke at each position teaches. A miss belongs to the grams ending at that position. Pace is the sum of the gram's own transitions (a single letter: the transition into it); a transition counts only when both ends were typed right first time and it took under 1500 ms (ms from the previous stroke, no erase between). The first letter of a word teaches misses but no pace. Letters fold to lower case. Extras and separators do not teach.
- `rank`: as the spec says (expected extra time, shrunk towards typical). `heat` spreads usefully across 0..1 and is comparable between runs, not rescaled so that the top one is always 1.
- Adapt targets only grams found in the vocabulary, up to six, diverse. Two grams that always travel together ("th", "the") do not both take a slot unless the longer one is clearly worse.
- Adapt text: at least 70% of words hold a target, each target appears, targets get turns in proportion to heat, no word twice within the last 4, common words preferred so it reads like English. Length follows `count`. Punctuation and numbers still apply.
- With too little evidence adapt gives varied common words with `targets` empty.
- Drill text: for each gram in turn, the bare gram twice, then three words that hold it. A gram no word holds is drilled bare. Letters, digits and punctuation in a gram all work.
- Punctuation follows English habits: sentences start with a capital and end with . ? or !, commas inside, now and then quotes, hyphens, semicolons. Code lists get brackets, operators and semicolons instead.
- Quote mode picks by length and gives words plus source.

- [ ] Tests for each rule, with a seeded random source
- [ ] Simulation test: a synthetic typist slow at two pairs and missing one triple. After 5 runs of plain text all three rank in the top; adapt text holds them at least 3 times as often as plain text; after the typist improves, they cool and leave the targets within a few runs
- [ ] One slip in an otherwise clean run does not reach the top three
- [ ] `parseModel` survives junk, wrong versions and hostile keys such as `__proto__`
- [ ] `createText` takes under 5 ms and `learn` under 10 ms for a 120-second run with the 10k list
