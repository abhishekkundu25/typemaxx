# Keyboard and sound

Key sounds, and a drawn keyboard under the words that lights up with what is typed.

## Sub-features

- `sound` in the top bar turns the last chosen sound on and off, *creamy* at first. The menu has all four: creamy, thock, click, tick.
- *creamy* is a recording, with a press and a release for each key. It is downloaded when it is first used. The others are synthetic.
- `on-screen keyboard` draws a US keyboard. The key that was typed lights up, white when it was right and red when it was wrong, with the Shift of the free hand for capitals and upper signs.

## How to get to it (user POV)

- Click `sound` in the top bar, or Escape and type `creamy`, `thock`, `click` or `tick`. On a phone only the menu has it.
- Escape, type `on-screen`, Enter.

## Driving it with verify.mjs

`verify.mjs keyboard-and-sound`. It types in silence, turns the sound on by mouse, counts one piece of the recording for a key going down and one for it coming up, draws the keyboard, types a wrong `?` and finds the red key and the left Shift, then turns the sound off and finds silence.

Proof: `.verify/keyboard-and-sound/question-mark-with-shift.png`, and the count of played pieces.

Not driven: how it sounds, which only a person can judge, and the three synthetic sounds. `tests/e2e/sound.spec.ts` checks the cuts in the recording.

## Gotchas

- The browser is muted. The drive counts `AudioBufferSourceNode.start`, which runs all the same.
- The first key after turning it on opens the audio device and may count twice. Empty the count after a short wait.
- A key is lit for 110 ms. Stop the page's clock before typing it, or a check comes too late.
