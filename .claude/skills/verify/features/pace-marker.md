# Pace marker

A quiet tint runs along the words at a set speed, from the first key to the end of the text.

## Sub-features

- It waits on the first letter and sets off with the first key.
- It keeps its speed through letters and spaces, whatever the typist does. Extra letters shift it with the words.
- It changes line without crossing words, and leaves the view with its line.
- It never scrolls the words. Only the typist's cursor does.
- With smooth typing off or reduced motion it steps from letter to letter.
- It goes back to the start when the menu opens, and disappears when the run ends.
- A text without a pace has no marker.

## How to get to it (user POV)

Until push mode is in the app, only on the harness page: `/harness/stage.html?pace=60`, in words per minute.

## Driving it with verify.mjs

`verify.mjs pace-marker`. In a dark and a light theme it waits, types six letters, lets the marker pass, types past it again and finishes the text.

Proof: `.verify/pace-marker/dark-marker-ahead.png`, `dark-marker-behind.png`, and the same two for `light`.

## Gotchas

- Its place depends only on the time since the first key. To check a place, stop the clock with Playwright's `page.clock`, as `tests/e2e/stage.spec.ts` does.
- A marker outside the view is clipped, not hidden: use `toBeInViewport`, not `toBeVisible`.
