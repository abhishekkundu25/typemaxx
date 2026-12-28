# Spec: look ahead

## Problem

Fast typists read about three to eight letters ahead of their fingers. Nothing in typemaxx asks for that: every letter stays in view until it is typed.

## Solution

A mode, `ahead`. The next letters after the caret are hidden, so the typist has to have read them already. How many is a setting: `auto`, or 1 to 8.

- Text: a passage from a book, in the length that is set. Sentences are what can be read ahead.
- The letters to come are underlined from the start and hidden from the first key on. Version 0.4 had no line, and the mode looked as if it did nothing.
- A miss, or a second without a key, shows them again until the word is left. That is a peek.
- Auto starts at 3. Spaces do not count. A run with at least 95% accuracy and peeks in at most one word in ten hides one more. Under 88%, or peeks in more than three words in ten, hides one fewer. These numbers are our guess.
- Runs are kept in history with their label and not learned: mistakes here come from memory, not from the fingers.
- Every result says how long a word takes to start against a letter inside one, and what is usual in this typist's last ten ordinary runs. That is how to see whether it helps.

## Evidence

Reading ahead goes with skill. No study was found that trained it in typists and measured speed afterwards, and it may be a result of speed. The mode is an experiment.

## Budgets

The bench passes with letters hidden, and ordinary keys still read no layout.

## Out of scope

Hiding by words.

## Since version 0.11

Letters can be hidden in time, words, quote and custom as well, with a setting of their own, `hide`. It is off at first. `hidden` stays the number of ahead mode, which has no off, so nobody finds their letters gone after an update.

- Not in adapt: it has to see which letters are slow. Not in push: with a marker as well, a lost run would not say which of the two was too much.
- Such a run has a label that starts with `ahead`, in every mode. So it is never compared with ordinary runs, does not count for the usual speed or the goals of push, and is not learned. A quote with hidden letters has the label of ahead mode, because it is the same exercise.
- Auto has one level for all modes.
- The line above the words says how many are hidden and has a way to show them again.
