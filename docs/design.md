# Design

typemaxx finds the rough edges in your typing and files them down. Until version 0.3 it was called fettle, which is to trim the rough edges off a casting. The name is loud and the page stays quiet: only the name is a joke.

## The idea

One idea carries the whole interface: **heat is weakness**. A gram you fumble runs hot. Practise it and it cools to the colour of ordinary text. The same scale (`--heat` 0..1 → `--heat-color`) colours the target grams in the words you are about to type, the keys on the drawn keyboard, the bars on the weak spots screen and the before/after on the results. Heat colour is never used for anything else, and errors have their own colour.

The default theme, Quench, is hot metal going into cold water: deep teal ground, coral caret, amber heat.

## Voice of the page

- **Typing is the page.** The first screen belongs to it, and what the site is stands below, out of sight until somebody scrolls. On the test screen there are the words, a one-line summary of the current test above them, and the key hints at the bottom. From the first key until the end or a mouse move, everything but the words, caret and live numbers fades out.
- **Keyboard first.** Every action has a key, and the key is shown where the action is. A mouse needs one click for everything that is done often: start over and new words sit right under the words, the modes in the top bar, the menu at its end, and what comes next on the results stays in view. These buttons have a quiet fill, are at least 2.5rem high and fade with the rest while typing.
- **Vim keys move and never type.** With the setting on, letters stand for arrows in the menu and on every screen but the test (`src/ui/vim.ts`). A screen does not know: it hears an arrow. `/` hands the letters to a search, and the page shows which of the two it is: the field of the menu has a caret only while it takes letters, and the line under the picks says what is being found. Hints name the vim key where there is one, in the same place and the same type.
- **Esc is one step out.** First out of what somebody is in the middle of (a question, a filter, a search, a field), then out of the page. It opens the menu only on the test and the results, where there is no page to step out of. What a step out would cost is kept in memory: an unused paste, and the picks on the weak spots.
- **Large type does the work.** Hierarchy comes from size and from `--text` against `--sub`, in two weights (400 and 600). No boxes around things that spacing already groups. No card grids, badges, gradients, glows, glass or drop shadows; the menu is the only floating surface.
- **Sentence case or lower case, plain verbs.** Labels are what the thing is: "accuracy", "weak spots", "practise these". No tracked-out capitals, no eyebrow labels, no decorative icons, no emoji, no exclamation marks.
- **Numbers use tabular figures** (`font-variant-numeric: tabular-nums`) and never shift the layout as they change.

## Type

Spline Sans for the interface, Spline Sans Mono for the words. They are one family, so the typed text and the page around it agree. The typing font and size are settings; use `--font-type` and `--type-size` for anything the user types and for every gram shown as a gram.

## Motion

- The caret and the scrolling lines follow a spring (`src/ui/stage/glide.ts`) that keeps its speed when the next key comes, so steady typing is one steady glide. It never passes the letter, is there within 170 ms of the last key, and stays within two letters even at 200 words a minute. Only `transform` moves.
- A typed letter changes at once: it takes the caret's colour and cools to `--text` behind it in 420 ms. Wrong letters do not cool, they are red and stay red.
- The pace marker is a tint of `--text` behind one letter: no edge, no hue, because the accent is the caret and amber is heat. It moves evenly, never scrolls the words, and is clipped with its line. A tick above the letter was tried and read as an accent on it.
- Hidden letters fade out in 80 ms and come back at once, because someone who needs them is waiting. A line in the caret's colour runs under them, from before the first key: without it the mode looked broken.
- The drawn keyboard lights what was typed and never says what comes next. Where a sign needs Shift, the Shift of the free hand lights with it.
- A recorded key sound follows the finger: down when the key goes down, up when it comes up, nothing while it is held. A key keeps its character but never repeats itself: each stroke takes another of five recordings that sound alike, with a force of its own, and lighter in a burst. Wrong keys sound like right ones; the red letter says enough. Sound is off until somebody asks for it.
- "Smooth typing" off, or reduced motion, turns all of that off together, and the marker steps from letter to letter.
- Screens change with one short move (fade plus at most 8px, `--calm`, `--out`). Results may take one longer moment: the chart line draws in and the speed is already readable while it does.
- Two kinds of run throw sparks off the line while it is drawn, and a burst where it lands, and hop on the axis of the chart: a best, once there are three earlier runs of its kind, and a goal reached in push. A single size, no sound, about two seconds, and they are gone when the page is. Any other run ends quietly, or the sparks would mean nothing. Streaks in `--text` and `--accent`, never a glow.
- Nothing loops, except the caret's blink while waiting.
- `prefers-reduced-motion` removes movement and keeps every state readable.

## The line

The statistics page is one chart, not a dashboard. Everything on it answers to the stretch of the line that is looked at: the title, the five figures, the list and the kinds. The figures are also the choice of what the line shows, and the list repeats the line turned downwards, one dot a run on one scale. Dates are real, so a break in practice is a gap. The line and the picked stretch are `--text`, the rest `--sub`; the accent marks only the run under the pointer, and heat has no place here. A number that mixes kinds of runs says which ones count.

## Floors

- 4.5:1 for `--sub`, `--accent`, `--error` and `--hot` on `--bg`; 7:1 for `--text`. A test holds every theme to it. The one letter under the pace marker may fall below, to 3.7:1 at worst, for the moment the marker is on it.
- Colour is never the only signal: errors are underlined too, heat is accompanied by a number or position.
- Works from 360px wide. No horizontal page scroll. Visible focus everywhere.
- British English in copy ("practise" is the verb, "practice" the noun).
