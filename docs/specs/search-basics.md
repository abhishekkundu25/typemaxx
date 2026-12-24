# Spec: found and understood

Written on 25 December 2026, after the first build and from the plan agreed before it, so that the build could be checked against something. Design: [design](../design.md). Evidence for the pages: [research](../research/typing-practice.md).

## Problem statement

Somebody who searches for typemaxx finds nothing. Somebody who gets the link sees a bare address. Nothing blocks a search engine, but there is nothing for it to read either: the page is called "typemaxx", has no heading, and its text is random practice words that change on every visit. There is one page, so it can answer one kind of search.

## Solution

The site says what it is, once, below the first screen. Five pages each answer a question that people have about typing and that typemaxx has something to say on. Search engines get a title, a description and a list of pages. A shared link shows a picture and a sentence.

## User stories

1. As a typist, I want the page to open on the words as before, so that I can type at once.
2. As a typist, I want everything but the words gone while I type, the new text included.
3. As a typist who scrolled down and starts typing, I want the words back in view with no letter lost.
4. As a first-time visitor, I want to read in a few lines what this is, what it costs and where my data goes.
5. As a mouse user, I want one click to that explanation, because nobody guesses that there is something below.
6. As a visitor on the results, weak spots or statistics, I want that screen to end where it ends.
7. As somebody who searches for a typing test that trains weak letters, I want a result whose title says so.
8. As somebody with a slow pair, I want to know which pairs matter and how to practise them.
9. As somebody who looks at every letter, I want an exercise for reading ahead, and a way in to the mode that does it.
10. As a fan of creamy keyboards, I want to hear the sound on the page itself, before I decide anything.
11. As somebody who wants to type faster, I want to know what is proven and what is not, with the sources.
12. As somebody choosing between trainers, I want a fair comparison that also says when to use another one.
13. As a user of Monkeytype or Keybr, I want what is said about them to be right.
14. As a reader on a phone, I want each page to fit, its tables included.
15. As a reader with a light theme, I want the pages in the theme I type in.
16. As a reader, I want to go from any page to typing, and to the other pages.
17. As somebody who follows a link into a mode, I want that mode, and my own choices left alone afterwards.
18. As somebody who shares the link in a chat, I want it to show what it is.
19. As a search engine, I want one address for each page, a list of them, and words that are there without running a script.
20. As a visitor who only types, I do not want to load more, or wait longer for a key.
21. As whoever adds a page later, I want to be told when I forgot the list, the sitemap or the description.

## Implementation decisions

- The explanation is in the page's own HTML, after the app and outside it. The first screen is as tall as the window, so nothing on it moves. It has the only `h1` of the test screen; the other screens hide it and have their own.
- The pages are plain HTML files, one folder each, built by the same tool. One module lists them and gives every page its canonical address, sharing tags, header and links to the others, all from the page's own title and description.
- A link may choose a mode and a sound, checked against the settings table, and nothing else. It is applied once and removed from the address.
- The sound page uses the same sound module as the test, not a copy.
- The tables of common pairs and triples come from the table that ranks weak spots.
- The pages wear the visitor's theme and no other setting.
- The sitemap and `robots.txt` are files. The sitemap gives addresses only: a date nobody keeps up to date is worse than none.
- The picture for shared links is drawn by a script and committed.
- The GitHub repository's website field points at https://typemaxx.com. It is a setting, not a file, and changes with the pull request.

## Testing decisions

- Browser tests hold what a visitor sees: typing first, the text gone while typing, the scroll back, the other screens, links into modes, every page on a phone in a light theme, the sounding field. Prior art: `tests/e2e/app.spec.ts`, `tests/e2e/sound.spec.ts`.
- Unit tests hold what is easy to forget: the list, the folder and the sitemap name the same pages; titles and descriptions are there, unlike each other and short enough; links inside the site lead somewhere.
- Facts cannot be tested by code. They are checked against their sources by somebody who did not write them.
- Budgets: first load under 45 KB of script, the slowest key under 8 ms, as in `scripts/bench.mjs`.

## Principles

- **Typing is the page** (`docs/design.md`): the explanation is below the first screen and fades with the rest.
- **One source for each fact:** titles, sharing tags and page links follow from the page and one list.
- **Parsers at the boundary:** an address is input from outside, so a link into a mode goes through a parser.
- **Say what is not known:** every page tells what nobody has shown, also where that is about typemaxx.

## Out of scope

Search Console, links from other sites and posts about the site, which only the owner can do. More pages. Translations. Structured data. Any promise about a place in the results.
