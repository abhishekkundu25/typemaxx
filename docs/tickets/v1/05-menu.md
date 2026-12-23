# 05: Esc menu, themes, fonts, sound

**What to build:** Escape opens the one menu that controls everything, and it is a pleasure to use: instant, keyboard-first, live behind the panel.

**Blocked by:** 01

**Status:** ready-for-agent

- Prototype two different layouts in throwaway HTML in the scratch directory, screenshot them, choose by the design doc and say why in the report. Then build one.
- Rows derive from `SCHEMA` and the actions. Rows that do nothing in the current mode (for example time in words mode) are hidden.
- ↑↓ moves between rows, ←→ changes the value at once, Enter runs an action or steps a value, typing filters rows and options ("nord", "1k", "60", "thock"): a match on an option puts Enter on that option. Backspace edits the filter. Escape clears a filter first, then closes. Tab stays inside.
- Themes are chosen by looking: each option shows its own colours, and moving through them restyles the page live.
- It opens in one frame of work and is usable before the animation ends. The page stays visible behind it.
- ARIA: dialog, labelled filter, rows and values announced. Focus returns where it was.
- 18 themes from the ids in the schema. The eight known names follow their published palettes, adjusted only as far as the contrast floors need. The ten originals each have a point of view.
- Fonts other than the default load on demand. Sounds: synthesised, under 5 ms to schedule, a wrong key sounds different.

- [ ] Unit test: every theme meets the floors in the design doc, error and hot are distinguishable from each other and from sub, and Quench equals the values in `tokens.css`
- [ ] Unit tests for filter matching and value stepping as pure functions
- [ ] `tests/e2e/menu.spec.ts`: every key above, mouse, filter to a theme, live change, confirm step, focus return, no overflow at 360 px
