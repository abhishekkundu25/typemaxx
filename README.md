# typemaxx

A typing trainer that finds the letter combinations that slow you down, then makes you practise exactly those. Everything is a key away: Escape opens one menu with modes, word lists, punctuation, numbers, 18 themes, fonts, carets and key sounds.

**Try it: https://typemaxx.com**

![Adapt mode, training six weak combinations](docs/images/adapt.png)

![Push mode, with the marker ahead of the caret](docs/images/push.png)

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
| Esc | one step back: from weak spots, statistics or your text to the words. On the words and the results it opens the menu, and in the menu it closes it. A run waits meanwhile and goes on with your next key; in push and with hidden letters it starts over |
| Tab | restarts, or starts what the results say comes next |
| T, R, W on the results | practise your weak spots, repeat the same words, open weak spots |
| Shift+Enter | starts the same words over |
| Shift+Tab | leaves a drill |
| ←→ on the statistics | an earlier or a later stretch, or from run to run when the line has the focus |

`vim keys` in the menu, off by default, moves you around by letters. The arrows still work, and typing a text stays as it is.

| Key | Does, with vim keys on |
|---|---|
| h j k l | what ←↓↑→ do, in the menu and on every screen but the test |
| gg, G | the first and the last row or combination, or the top and the bottom of the page |
| / | finds: a setting in the menu, a combination on the weak spots. Until then letters do not search |
| Enter | chooses what the menu has found, or keeps what the weak spots have. Then letters move again |
| Esc | gives up what `/` began. When nothing is being looked for, one step back, as without vim keys |
| q | the same step back: out of the menu, weak spots, statistics or your text |

Or use the mouse: the modes are in the top bar, and the buttons under the words start over or bring new ones.

**Key sounds:** `sound` in the top bar turns them on. *creamy* is a real keyboard, a recorded Rainy 75, cut into single keys: you hear each key go down, and come up when you let go. *thock*, *click* and *tick* are synthetic. The recording is only downloaded when it is used.

In the menu, ↑↓ moves, ←→ changes, and typing finds: `1k`, `nord`, `punct`, `adapt`, `paste`.

| Mode | What you type |
|---|---|
| time, words, quote | common words against the clock or by number, or a passage from a book |
| adapt | words around your weakest combinations, then an ordinary text, in turns. When nothing stands out it says so and gives ordinary text |
| push | words with a marker 2 wpm above your recent speed. You reach the goal when your wpm at the end is at least the marker's, so mistakes are fine as long as you make up for them. You get three tries at the same words, then an easy run |
| ahead | a passage from a book with the next letters hidden, so you have to read ahead. `hidden letters` is auto, which follows how you do, or 1 to 8. A miss or a second's wait shows them again. In time, words, quote and custom, `hidden letters` in the menu does the same with the text you are on |
| custom | your own text or code, a passage at a time. typemaxx remembers where you were. What you pasted and have not used yet stays in the field until the tab closes |

A new best throws sparks, once you have three earlier runs of the same kind. So does reaching the goal of a *push*. If your system asks for reduced motion, there are none.

On the weak spots screen, pick any combination to drill only that. Picks stay until you drill or clear them, or the tab closes.

**On-screen keyboard**, in the menu, draws a US keyboard under the words. The keys for numbers and signs show both their characters, and what you type lights up, with the Shift to hold for capitals and upper signs. On a phone there is only room for the letters and a few signs.

![The on-screen keyboard after typing a question mark](docs/images/keyboard.png)

Missing something? `feedback` at the bottom of the page opens a new issue here.

**Statistics**, in the top bar, is one long line of your speed over real dates. Drag over it to look at any stretch and compare it with the one before. The line can also show accuracy, consistency, word starts or time practised. Runs of different kinds are not comparable, so only time, words and quote runs count until you say otherwise.

![The statistics page: speed over nine months, with the last three picked](docs/images/statistics.png)

**To read:** `about` at the bottom of the page says what this is, and five pages go with it: [slow letter pairs](https://typemaxx.com/learn/slow-letter-pairs/), [reading ahead](https://typemaxx.com/learn/reading-ahead/), [creamy sounds](https://typemaxx.com/learn/creamy-keyboard-sounds/), [how to type faster](https://typemaxx.com/learn/how-to-type-faster/) and [a comparison with Monkeytype and Keybr](https://typemaxx.com/learn/monkeytype-keybr-comparison/). A link such as `https://typemaxx.com/?mode=ahead` opens a mode.

## How it learns

After each run, typemaxx looks at every letter, pair and triple you typed (a *gram*) and updates two numbers: how often you miss it and how long it takes you.

- Only your first try at each letter counts. Pauses over 1.5 seconds do not count as slowness.
- A gram is compared with *your* typical gram of the same length, so the list means something at any speed.
- Cost is the extra time per occurrence: the slowness, plus the miss rate times what a miss costs to fix. With little evidence it is pulled towards typical, so one slip does not top the list.
- A gram is a weak spot only when luck does not explain it: the more grams compete, the more evidence one of them needs.
- The weak spot that costs you most time in everyday English comes first, so a common pair beats a rare triple.
- Recent runs count more. As a gram gets easier it cools down and adapt moves on.
- When a pair is the real problem, its letters and the triples around it are left out: you train "th", not "h", "the" and "oth".
- Runs with more misses than hits are shown but not learned. Push runs and runs with hidden letters are not learned either: their mistakes were invited, or came from memory.
- "Starting a word" on the results is the time into a first letter against the time between letters inside a word. Reading ahead should bring it down; whether training that makes you faster is not proven.

What the evidence says about typing practice, and where it is thin: [docs/research/typing-practice.md](docs/research/typing-practice.md).

Your data, your own text included, stays in your browser's storage. Export, import and erase are in the menu. The last 10,000 runs are kept, which is years, but only in that browser: clearing its data erases them, and Safari may do so after a week without a visit. Save a copy now and then.

## Checks

```sh
node .claude/skills/verify/scripts/verify.mjs --all   # a few seconds, while you work
npm run typecheck && npm run lint && npm test
npx playwright install chromium   # once
npm run e2e
npm run bench                     # speed budgets on the production build
```

Benchmark on an Apple silicon Mac with 12 cores, headless Chromium, 5 runs of 300 keys: 95% of keys take at most 0.3 ms of script, the slowest 0.5 ms. First load is 43 KB of JavaScript, gzipped.

## Credits

- The English word lists, and the table of how often each combination occurs, are adapted from [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave and are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They also draw on [wikipedia-word-frequency](https://github.com/IlyaSemenov/wikipedia-word-frequency) and [SCOWL](http://wordlist.aspell.net/). Changes and full notices: [src/data/SOURCES.md](src/data/SOURCES.md).
- Quotes come from books in the public domain in the United States, checked against Project Gutenberg.
- The creamy key sound is cut from [Typing on a rainy 75](https://freesound.org/people/Techrul/sounds/815614/) by Techrul, CC0.
- Fonts: Spline Sans, Spline Sans Mono, JetBrains Mono, IBM Plex Mono and Commit Mono, all under the SIL Open Font License, packaged by Fontsource.
- The nord, dracula, gruvbox, catppuccin, rosé pine, tokyo night, solarized and github themes follow those projects' palettes, adjusted for contrast.
