import { expect, test } from "vitest";
import { createSession, type Session, wordsReached } from "./session.ts";

/** Types a script one key per 100 ms. `<` erases a letter, `«` a word. */
function play(session: Session, script: string, from = 0) {
  let at = from;
  let last: ReturnType<Session["type"]> = { kind: "none" };
  for (const key of script) {
    if (key === "<") last = session.erase("char", at);
    else if (key === "«") last = session.erase("word", at);
    else last = session.type(key, at);
    at += 100;
  }
  return last;
}

test("a run starts on the first letter and counts time from it", () => {
  const s = createSession(["the", "cat"]);
  expect(s.phase).toBe("ready");
  expect(s.elapsed(9000)).toBe(0);
  s.type("t", 5000);
  s.type("h", 5120);
  expect(s.phase).toBe("running");
  expect(s.elapsed(5200)).toBe(200);
  expect(s.strokes).toEqual([
    { kind: "char", at: 0, word: 0, pos: 0, expected: "t", typed: "t" },
    { kind: "char", at: 120, word: 0, pos: 1, expected: "h", typed: "h" },
  ]);
});

test("space and erase before the first letter do nothing and start nothing", () => {
  const s = createSession(["the"]);
  expect(play(s, " <«")).toEqual({ kind: "none" });
  expect(s.phase).toBe("ready");
  expect(s.strokes).toEqual([]);
});

test("each input names exactly the letters it changed", () => {
  const s = createSession(["the", "cat"]);
  expect(play(s, "th")).toEqual({ kind: "letters", word: 0, from: 1, to: 2 });
  expect(play(s, "<")).toEqual({ kind: "letters", word: 0, from: 1, to: 2 });
  expect(play(s, "xyz")).toEqual({ kind: "letters", word: 0, from: 3, to: 4 });
  expect(play(s, "«")).toEqual({ kind: "letters", word: 0, from: 0, to: 4 });
  expect(play(s, "the ")).toEqual({ kind: "word", left: 0, entered: 1 });
  expect(s.cursor).toEqual({ word: 1, pos: 0 });
});

test("letters past the end are extras, and the ninth is refused", () => {
  const s = createSession(["at", "it"]);
  play(s, "at12345678");
  expect(s.typed(0)).toBe("at12345678");
  expect(s.type("9", 5000)).toEqual({ kind: "none" });
  expect(s.strokes).toHaveLength(10);
  expect(s.tally()).toEqual({ correct: 2, incorrect: 0, extra: 8, missed: 0 });
  expect(s.strokes.at(-1)).toMatchObject({ pos: 2, expected: " ", typed: "8" });
});

test("space with nothing typed in the word is ignored", () => {
  const s = createSession(["at", "it", "on"]);
  expect(play(s, "at  ")).toEqual({ kind: "none" });
  expect(s.cursor).toEqual({ word: 1, pos: 0 });
  expect(s.strokes).toHaveLength(3);
});

test("space inside a word skips the rest, which counts as missed", () => {
  const s = createSession(["planet", "it"]);
  play(s, "pl ");
  expect(s.cursor).toEqual({ word: 1, pos: 0 });
  expect(s.tally()).toEqual({ correct: 2, incorrect: 0, extra: 0, missed: 4 });
  expect(s.strokes.at(-1)).toMatchObject({ word: 0, pos: 2, expected: "a", typed: " " });
});

test("the letters still ahead in the current word are not missed", () => {
  const s = createSession(["planet"]);
  play(s, "plx");
  expect(s.tally()).toEqual({ correct: 2, incorrect: 1, extra: 0, missed: 0 });
});

test("backspace steps back into a wrong word, at the place it was left", () => {
  const s = createSession(["planet", "it"]);
  expect(play(s, "pl <")).toEqual({ kind: "word", left: 1, entered: 0 });
  expect(s.cursor).toEqual({ word: 0, pos: 2 });
  expect(s.typed(0)).toBe("pl");
  play(s, "anet ", 1000);
  expect(s.typed(0)).toBe("planet");
  expect(s.cursor.word).toBe(1);
});

test("backspace does not step back into a correct word", () => {
  const s = createSession(["at", "it"]);
  play(s, "at ");
  expect(s.erase("char", 900)).toEqual({ kind: "none" });
  expect(s.erase("word", 900)).toEqual({ kind: "none" });
  expect(s.cursor).toEqual({ word: 1, pos: 0 });
  expect(s.strokes).toHaveLength(3);
});

test("word erase clears the current word first, then steps back and clears the wrong one", () => {
  const s = createSession(["at", "it", "on"]);
  play(s, "ax itx");
  expect(s.erase("word", 900)).toEqual({ kind: "letters", word: 1, from: 0, to: 3 });
  expect(s.cursor).toEqual({ word: 1, pos: 0 });
  expect(s.erase("word", 1000)).toEqual({ kind: "word", left: 1, entered: 0 });
  expect(s.cursor).toEqual({ word: 0, pos: 0 });
  expect(s.typed(0)).toBe("");
  expect(s.erase("word", 1100)).toEqual({ kind: "none" });
  expect(s.strokes.filter((k) => k.kind === "erase")).toEqual([
    { kind: "erase", at: 900, word: 1, pos: 0 },
    { kind: "erase", at: 1000, word: 0, pos: 0 },
  ]);
});

test("a run of wrong words can be erased one after another", () => {
  const s = createSession(["at", "it", "on"]);
  play(s, "ax ix ««");
  expect(s.cursor).toEqual({ word: 0, pos: 0 });
});

test("the text ends on the last letter of the last word when it is right", () => {
  const s = createSession(["at", "it"]);
  play(s, "at i");
  expect(s.phase).toBe("running");
  s.type("t", 400);
  expect(s.phase).toBe("done");
  expect(s.elapsed(99_999)).toBe(400);
  expect(s.type("x", 500)).toEqual({ kind: "none" });
  expect(s.erase("char", 500)).toEqual({ kind: "none" });
});

test("a wrong last letter keeps the run open until it is fixed", () => {
  const s = createSession(["at"]);
  play(s, "ax");
  expect(s.phase).toBe("running");
  play(s, "<t", 200);
  expect(s.phase).toBe("done");
});

test("space after a wrong last word ends the text and leaves the word", () => {
  const s = createSession(["at", "item"]);
  play(s, "at ix ");
  expect(s.phase).toBe("done");
  expect(s.cursor).toEqual({ word: 2, pos: 0 });
  expect(s.tally()).toEqual({ correct: 3, incorrect: 1, extra: 0, missed: 2 });
});

test("the clock ends a run at the time it is given", () => {
  const s = createSession(["at", "it"]);
  s.type("a", 1000);
  s.finish(16_000);
  expect(s.phase).toBe("done");
  expect(s.elapsed(0)).toBe(15_000);
  s.finish(20_000);
  expect(s.elapsed(0)).toBe(15_000);
});

test("extending keeps the run going past the old end", () => {
  const s = createSession(["at"]);
  s.type("a", 0);
  s.extend(["it"]);
  s.type("t", 100);
  expect(s.phase).toBe("running");
  expect(s.words).toEqual(["at", "it"]);
});

test("time never runs backwards", () => {
  const s = createSession(["the"]);
  s.type("t", 1000);
  s.type("h", 1200);
  s.type("e", 1100);
  expect(s.strokes.map((k) => k.at)).toEqual([0, 200, 200]);
  expect(s.elapsed(0)).toBe(200);
});

test("a pause stops the clock until the next key that does something", () => {
  const s = createSession(["the", "cat"]);
  s.pause(100);
  expect(s.phase).toBe("ready");
  play(s, "th", 1000);
  s.pause(1300);
  expect(s.phase).toBe("paused");
  expect(s.elapsed(60_000)).toBe(300);
  // Neither a second pause nor a key without effect starts it again.
  s.pause(70_000);
  s.erase("char", 80_000);
  s.erase("char", 80_050);
  expect(s.erase("char", 80_100)).toEqual({ kind: "none" });
  s.pause(80_200);
  expect(s.type(" ", 90_000)).toEqual({ kind: "none" });
  expect(s.phase).toBe("paused");
  expect(s.elapsed(90_000)).toBe(500);
  s.type("t", 100_000);
  s.type("h", 100_120);
  expect(s.phase).toBe("running");
  expect(s.elapsed(100_200)).toBe(700);
  expect(s.strokes.map(({ at }) => at)).toEqual([0, 100, 300, 350, 500, 620]);
  expect(s.strokes.map((k) => k.kind === "char" && k.resumed === true)).toEqual([
    false,
    false,
    false,
    false,
    true,
    false,
  ]);
});

test("a run can end while it is paused, and is over then", () => {
  const s = createSession(["the", "cat"]);
  play(s, "the", 1000);
  s.pause(1250);
  s.finish(9000);
  expect(s.phase).toBe("done");
  expect(s.elapsed(0)).toBe(250);
  s.pause(9500);
  expect(s.phase).toBe("done");
});

test("the words reached are those with a key in them, also after going back", () => {
  const reached = (script: string) => {
    const s = createSession(["one", "two", "three"]);
    play(s, script);
    return wordsReached(s.strokes);
  };
  // After a space the next word has no key yet.
  expect(["on", "one ", "one t", "onx <", "onx t<<", "one two three"].map(reached)).toEqual([
    1, 1, 2, 1, 2, 3,
  ]);
});
