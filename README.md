# fettle

A typing trainer that finds the letter combinations that slow you down, then makes you practise exactly those. Everything is a key away: Escape opens one menu with modes, word lists, punctuation, numbers, 18 themes, fonts, carets and key sounds.

**Try it: https://abhishekkundu25.github.io/fettle/**

*To fettle: to trim the rough edges off a casting.*

![Adapt mode, training six weak combinations](docs/images/adapt.png)

![The Escape menu in the ultramarine theme](docs/images/menu.png)

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # a static site in dist/, for any web host
npm run preview    # serve dist/ locally
```

## Use it

| Key | Does |
|---|---|
| any letter | starts the test |
| Esc | opens and closes the menu, on every screen |
| Tab | restarts, or starts the next test from the results |
| T, R, W on the results | practise your weak spots, repeat the same words, open weak spots |
| Shift+Tab | leaves a drill |

In the menu, ↑↓ moves, ←→ changes, and typing finds: `1k`, `nord`, `punct`, `adapt`.

**Modes:** time, words, quote and adapt. Adapt builds its text around your weakest combinations. On the weak spots screen, pick any combination to drill only that.

## How it learns

After each run, fettle looks at every letter, pair and triple you typed (a *gram*) and updates two numbers: how often you miss it and how long it takes you.

- Only your first try at each letter counts. Pauses over 1.5 seconds do not count as slowness.
- A gram is compared with *your* typical gram of the same length, so the list means something at any speed.
- Cost is the extra time per occurrence: the slowness, plus the miss rate times what a miss costs to fix. With little evidence it is pulled towards typical, so one slip does not top the list.
- Recent runs count more. As a gram gets easier it cools down and adapt moves on.
- When a pair is the real problem, its letters and the triples around it are left out: you train "th", not "h", "the" and "oth".
- Runs with more misses than hits are shown but not learned.

Your data stays in your browser's storage. Export, import and erase are in the menu.

## Checks

```sh
npm run typecheck && npm run lint && npm test
npx playwright install chromium   # once
npm run e2e
npm run bench                     # speed budgets on the production build
```

Benchmark on an Apple silicon Mac with 12 cores, headless Chromium, 5 runs of 300 keys: 95% of keys take at most 0.3 ms of script, the slowest 0.5 ms. First load is 28 KB of JavaScript, gzipped.

## Credits

- The English word lists are adapted from [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave and are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They also draw on [wikipedia-word-frequency](https://github.com/IlyaSemenov/wikipedia-word-frequency) and [SCOWL](http://wordlist.aspell.net/). Changes and full notices: [src/data/SOURCES.md](src/data/SOURCES.md).
- Quotes come from books in the public domain in the United States, checked against Project Gutenberg.
- Fonts: Spline Sans, Spline Sans Mono, JetBrains Mono, IBM Plex Mono and Commit Mono, all under the SIL Open Font License, packaged by Fontsource.
- The nord, dracula, gruvbox, catppuccin, rosé pine, tokyo night, solarized and github themes follow those projects' palettes, adjusted for contrast.
