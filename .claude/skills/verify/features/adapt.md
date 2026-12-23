# Adapt

A mode that trains what is really weak in this typist's hands, and gives ordinary text when nothing is.

## Sub-features

- Up to six targets, the one that costs most time in everyday English first. At least 70% of the words hold one.
- A gram is a target only when luck does not explain it: `pinpoint` in `src/core/weakness.ts`, the one definition for every screen.
- Without targets the text is what words mode gives. `note` on the text says why: `learning` before about 2,000 letters, `steady` after that, `ordinary` when an ordinary turn was asked for.
- Turns: a text that trains is followed by an ordinary one, and that by training again. An ordinary one counts as a words run.
- A drill shows the bare gram once, then three words that hold it.

## How to get to it (user POV)

- Escape, type `adapt`, Enter.
- After a run: T drills the weak spots. On the weak spots screen, pick some and press Enter.

## Driving it with verify.mjs

`verify.mjs adapt`. It seeds the model of a typist whose `th` is 1.8 times too slow, reads the target and the words, types them, opens the weak spots, finds ordinary text as the next turn, drills the pair, then seeds a typist without a weakness and finds no target. The models come from the synthetic typist of `src/core/weakness.fixture.ts`, 20 runs of 50 words each.

Proof: `.verify/adapt/weak.png`, `weak-spots.png`, `drill.png` and `even.png`.

## Gotchas

- Typists without a weakness still get a target now and then: 1 in 20 in the simulation. The drive's seed is one of the others.
- A run of one word list only holds what the list holds, so a rare weakness takes longer to show.
