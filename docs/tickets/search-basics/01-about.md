# 01: What the site is, below the words

**What to build:** a heading and a short explanation below the first screen, a way down to it, and links that open a mode.

**Blocked by:** –

**Status:** done

- [x] The explanation starts below the first screen and fades from the first key, in `tests/e2e/learn.spec.ts`
- [x] Typing after scrolling down brings the words back and loses no letter
- [x] Weak spots and statistics show one heading, their own
- [x] `/?mode=…&sound=…` applies once, ignores the rest and leaves the address clean
- [x] The slowest key stays under 8 ms
