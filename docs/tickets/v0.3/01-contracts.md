# 01: Contracts and the fast check

**What to build:** the types, settings and storage the other slices compile against, and one command that proves a feature works in seconds.

**Blocked by:** –

**Status:** in progress

- `TestText` gains `note` and `pace`, `WeakSpot` gains `cost`, `RunRecord` gains `push`, history and export parse them.
- The `mode` setting gains `push` and `custom`; the menu shows each mode only the settings it reads.
- `.claude/skills/verify/`: `scripts/verify.mjs <feature>` runs the static checks, the feature's unit tests and its live drive together, on a free port, with nothing left running. `--list` and `--all`. A drive is one file, found by its name.

- [ ] `parseHistory` keeps a good `push` and drops a bad one, in `src/profile.test.ts`
- [ ] The menu model tests cover the two new modes
- [ ] The fast check passes for typing and menu in under 20 s, and fails when a drive fails
