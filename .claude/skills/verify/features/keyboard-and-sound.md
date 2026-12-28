# Keyboard and sound

Key sounds, and a drawn keyboard under the words that lights up with what is typed.

## Sub-features

- `sound` in the top bar turns the last chosen sound on and off, *creamy* at first and after a reload without sound. The menu has all four: creamy, thock, click, tick.
- *creamy* is a recording, with a press and a release for each key. It is downloaded when it is first used. The others are synthetic, one sound for each press, and a wrong key sounds lower.
- `on-screen keyboard` draws a US keyboard. The key that was typed lights up in the colour of the text when it was right and in red when it was wrong, with the Shift of the free hand for capitals and upper signs. Weak letters are tinted. On a phone there is only room for the letters and a few signs, without Shift.

## How to get to it (user POV)

- Click `sound` in the top bar, or Escape and type `creamy`, `thock`, `click` or `tick`. On a phone only the menu has it. `/?sound=thock` turns one on, and the page about creamy sounds has a field to try it: see [about and pages](learn.md).
- Escape, type `on-screen`, Enter.

## Driving it with verify.mjs

`verify.mjs keyboard-and-sound`. It types in silence, turns the sound on by mouse, counts one piece of the recording for a key going down, none while it is held and one for it coming up, draws the keyboard, types a wrong `?` and finds the red key and the left Shift, then turns the sound off and finds silence.

Proof: `.verify/keyboard-and-sound/question-mark-with-shift.png`. The pieces that were played are counted and not kept.

Not driven: how it sounds, which only a person can judge, and the three synthetic sounds. `tests/e2e/sound.spec.ts` checks the cuts in the recording.

## Gotchas

- The browser is muted. The drive counts `AudioBufferSourceNode.start`, which runs all the same.
- Turning it on plays a key at once, unless the recording takes longer than 0.4 s to arrive and unpack. Type until something plays, wait a moment, then empty the count.
- A key is lit for 110 ms. Stop the page's clock before typing it, or a check comes too late.
