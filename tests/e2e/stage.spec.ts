import { expect, type Page, test } from "@playwright/test";

// The trace recorder reads scroll positions in the page, which the layout check would count.
test.use({ trace: "off" });

/** Resolves once the font is in and the lines have been laid out with it. */
async function open(page: Page, query = "") {
  await page.goto(`/harness/stage.html?${query}`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}
/** Opens a text and stops the clock. From here only `page.clock.runFor` moves it. */
async function openStill(page: Page, query: string) {
  await page.clock.install({ time: 0 });
  await open(page, query);
  await page.clock.pauseAt(60_000);
}
const letter = (page: Page, char: string, n = 0) =>
  page.locator(".stage-word > span", { hasText: char }).nth(n);

/** Text of the words as drawn, extras included. */
const word = (page: Page, text: string) => page.locator(".stage-word").filter({ hasText: text });

/** How far the caret is from the left edge of a letter, and from the middle of its line. */
const caretGap = (page: Page, inWord: string, pos: number) =>
  page.evaluate(
    ([text, n]) => {
      const caret = document.querySelector(".stage-caret")?.getBoundingClientRect();
      const home = [...document.querySelectorAll(".stage-word")].find(
        (w) => w.textContent === text,
      );
      const target = home?.children[n]?.getBoundingClientRect();
      if (!caret || !target) return 999;
      const x = Math.abs(caret.left - target.left);
      const y = Math.abs(caret.top + caret.height / 2 - (target.top + target.height / 2));
      return Math.max(x, y / 3);
    },
    [inWord, pos] as const,
  );
const expectCaretOn = (page: Page, inWord: string, pos: number) =>
  expect.poll(() => caretGap(page, inWord, pos)).toBeLessThan(0.75);

/** The lines inside the view, top to bottom, and which of them holds the caret. */
const visibleLines = (page: Page) =>
  page.evaluate(() => {
    const view = document.querySelector(".stage-view")?.getBoundingClientRect();
    const caret = document.querySelector(".stage-caret")?.getBoundingClientRect();
    if (!view || !caret) throw new Error("no stage");
    const lines = [...document.querySelectorAll(".stage-line")]
      .map((l) => ({ text: l.textContent?.trim() ?? "", box: l.getBoundingClientRect() }))
      .filter(({ box }) => box.top > view.top - 2 && box.bottom < view.bottom + 2)
      .sort((a, b) => a.box.top - b.box.top);
    return {
      texts: lines.map((l) => l.text),
      current: lines.findIndex((l) => Math.abs(l.box.top - caret.top) < 2),
    };
  });
const state = (page: Page) =>
  page.evaluate(() => {
    const { starts, finishes, keys, more, finished } = window.harness;
    return { starts, finishes, keys, more, result: finished?.result };
  });

test("a text typed to its last letter ends with a measured result", async ({ page }) => {
  await open(page, "text=short");
  await page.keyboard.type("the cat sat", { delay: 40 });
  const got = await state(page);
  expect(got.starts).toBe(1);
  expect(got.finishes).toBe(1);
  expect(got.keys.map((k) => k.key).join("")).toBe("the cat sat");
  expect(got.result).toMatchObject({
    accuracy: 1,
    chars: { correct: 9, incorrect: 0, extra: 0, missed: 0 },
  });
  expect(got.result?.wpm).toBeGreaterThan(60);
  await expect(page.locator(".stage-ok")).toHaveCount(9);
  await page.keyboard.type("more");
  expect((await state(page)).keys).toHaveLength(11);
});

test("wrong, extra and missed letters show, and backspace takes them back", async ({ page }) => {
  await open(page, "text=short");
  await page.keyboard.type("txexx");
  await expect(letter(page, "h")).toHaveClass("stage-bad");
  await expect(page.locator(".stage-extra")).toHaveText(["x", "x"]);
  await page.keyboard.press("Backspace");
  await expect(page.locator(".stage-extra")).toHaveCount(1);
  await page.keyboard.type(" c ");
  await expect(page.locator(".stage-missed")).toHaveText(["a", "t"]);
  // Back into "cat", which is wrong, then through it and into "the".
  await page.keyboard.press("Backspace");
  await expect(page.locator(".stage-missed")).toHaveCount(0);
  await page.keyboard.press("Backspace");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Backspace");
  await expect(page.locator(".stage-extra, .stage-bad")).toHaveCount(0);
  await expect(page.locator(".stage-ok")).toHaveText(["t"]);
  await page.keyboard.type("he cat sat");
  expect((await state(page)).result?.chars.incorrect).toBe(0);
});

test("backspace stops at a correct word, and the ninth extra letter is refused", async ({
  page,
}) => {
  await open(page, "text=short");
  await page.keyboard.type("the ");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("catxxxxxxxxx");
  await expect(page.locator(".stage-extra")).toHaveCount(8);
  expect((await state(page)).keys.filter((k) => k.key === "Backspace")).toHaveLength(0);
});

for (const chord of ["Alt+Backspace", "Control+Backspace"]) {
  test(`${chord} clears the word, then the wrong one before it`, async ({ page }) => {
    // Only macOS has Option+Backspace.
    test.skip(chord.startsWith("Alt") && process.platform !== "darwin");
    await open(page, "text=short");
    await page.keyboard.type("thx ca");
    await page.keyboard.press(chord);
    await expect(page.locator(".stage-ok")).toHaveText(["t", "h"]);
    await expectCaretOn(page, "cat", 0);
    await page.keyboard.press(chord);
    await expect(page.locator(".stage-ok, .stage-bad")).toHaveCount(0);
    await expectCaretOn(page, "the", 0);
  });
}

test("the caret lands on the measured letter, extras and proportional fonts included", async ({
  page,
}) => {
  for (const query of ["", "font=Spline Sans Variable", "caret=block&size=2.4rem"]) {
    await open(page, query);
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    await page.keyboard.type("people oftenxy think ab");
    await expectCaretOn(page, "about", 2);
  }
});

test("lines scroll once the cursor passes the middle one, and the page stays put", async ({
  page,
}) => {
  await open(page);
  const lines = page.locator(".stage-line");
  const texts = (await lines.allTextContents()).map((t) => t.trim());
  const view = await page.locator(".stage-view").boundingBox();
  if (!view) throw new Error("no view");
  const row = (await lines.first().boundingBox())?.height ?? 0;
  expect(view.height).toBeCloseTo(row * 3, 0);

  await page.keyboard.type(`${texts[0]} `);
  await expect.poll(async () => (await lines.first().boundingBox())?.y).toBeCloseTo(view.y, 0);
  await page.keyboard.type(`${texts[1]} `);
  await expect
    .poll(async () => (await page.locator(".stage-caret").boundingBox())?.y)
    .toBeCloseTo(view.y + row, 0);
  await expect
    .poll(
      async () =>
        (
          await word(page, texts[2]?.split(" ")[0] ?? "")
            .first()
            .boundingBox()
        )?.y,
    )
    .toBeLessThan(view.y + row * 2);
  expect(await page.locator(".stage-view").boundingBox()).toEqual(view);
  // One finished line stays as a buffer, one waits below.
  await page.keyboard.type(`${texts[2]} `);
  await expect.poll(() => lines.count()).toBeLessThanOrEqual(5);
  await expect(page.getByText(texts[0] ?? "", { exact: true })).toHaveCount(0);
});

test("the caret jumps to a new line and never crosses the words", async ({ page }) => {
  await open(page);
  const first = (await page.locator(".stage-line").first().textContent())?.trim() ?? "";
  await page.keyboard.type(first);
  // The caret has to arrive before its place can be read.
  await page.waitForTimeout(150);
  const end = (await page.locator(".stage-caret").boundingBox())?.x ?? 0;
  await page.evaluate(() => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const caret = document.querySelector(".stage-caret");
      if (caret) seen.push(caret.getBoundingClientRect().left);
      if (seen.length < 15) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.keyboard.press("Space");
  const seen = () => page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  await expect.poll(async () => (await seen()).length).toBe(15);
  const left = (await page.locator(".stage-line").nth(1).boundingBox())?.x ?? 0;
  for (const x of await seen()) {
    expect(Math.min(Math.abs(x - left), Math.abs(x - end))).toBeLessThan(20);
  }
});

/** Types one letter, then says how far off the caret still is and which letters are cooling. */
const strike = (page: Page, char: string) =>
  page.evaluate((data) => {
    const left = () => document.querySelector(".stage-caret")?.getBoundingClientRect().left ?? 0;
    const before = left();
    document
      .querySelector(".stage-field")
      ?.dispatchEvent(
        new InputEvent("beforeinput", { inputType: "insertText", data, cancelable: true }),
      );
    const cooling = document
      .getAnimations()
      .filter((a) => a instanceof CSSAnimation && a.animationName === "stage-cool")
      .map((a) => (a.effect as KeyframeEffect).target?.textContent);
    return { moved: left() - before, cooling };
  }, char);

test("a right letter cools behind a gliding caret, a wrong one does not", async ({ page }) => {
  await open(page, "text=short");
  expect(await strike(page, "t")).toEqual({ moved: 0, cooling: ["t"] });
  await expectCaretOn(page, "the", 1);
  expect((await strike(page, "x")).cooling).not.toContain("h");
  // Laying the lines out again must not light up what was typed long ago.
  await page.waitForTimeout(500);
  await page.setViewportSize({ width: 400, height: 740 });
  await expect(page.locator(".stage-ok")).toHaveText(["t"]);
  expect((await strike(page, "e")).cooling).toEqual(["e"]);
});

test("smooth typing off and reduced motion both put the caret there at once", async ({ page }) => {
  const still = async () => {
    const { moved, cooling } = await strike(page, "t");
    expect(moved).toBeGreaterThan(10);
    expect(cooling).toEqual([]);
  };
  await open(page, "text=short&glide=off");
  await still();
  await open(page, "text=short");
  // The system setting can change while the page is open.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".stage-sheet")).toHaveAttribute("data-glide", "off");
  await still();
});

test("extra letters slide a full line and never move a word to another line", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page);
  const lines = page.locator(".stage-line");
  const before = await lines.allTextContents();
  await page.keyboard.type(`${before[0]?.trim()}xxxxxxxx`);
  const after = await lines.allTextContents();
  expect(after.slice(1)).toEqual(before.slice(1));
  await expect
    .poll(async () => {
      const caret = await page.locator(".stage-caret").boundingBox();
      const view = await page.locator(".stage-view").boundingBox();
      return caret && view ? view.x + view.width - caret.x : -1;
    })
    .toBeGreaterThan(8);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("a word wider than the line is cut over lines and can be typed", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, "text=long");
  const view = await page.locator(".stage-view").boundingBox();
  for (const line of await page.locator(".stage-line").all()) {
    const box = await line.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThan((view?.x ?? 0) + (view?.width ?? 0));
  }
  await page.keyboard.type(
    "a getElementsByClassNameAndThenSomethingElseEntirely word const addEventListener",
  );
  expect((await state(page)).result).toMatchObject({ accuracy: 1 });
});

test("a clock run ends at its limit with no key pressed", async ({ page }) => {
  await open(page, "text=clock&seconds=2");
  await expect(page.locator(".stage-count")).toHaveText("2");
  await page.keyboard.type("start with", { delay: 20 });
  await expect(page.locator(".stage-count")).toHaveText("1");
  await expect.poll(async () => (await state(page)).finishes).toBe(1);
  const { result } = await state(page);
  expect(result?.duration).toBe(2000);
  expect(result?.wpm).toBeCloseTo(10 / 5 / (2 / 60));
});

test("a key after the limit ends the run and is not counted", async ({ page }) => {
  await open(page, "text=clock&seconds=1");
  await page.keyboard.type("st");
  // The main thread is busy past the limit, so the key is handled before the timer.
  const typed = await page.evaluate(() => {
    const until = performance.now() + 1100;
    while (performance.now() < until);
    document
      .querySelector(".stage-field")
      ?.dispatchEvent(
        new InputEvent("beforeinput", { inputType: "insertText", data: "a", cancelable: true }),
      );
    return window.harness.finished?.session.strokes.length;
  });
  expect(typed).toBe(2);
  expect((await state(page)).result?.duration).toBe(1000);
});

test("a clock text grows below what the reader can see", async ({ page }) => {
  await open(page, "text=clock");
  await expect.poll(async () => (await visibleLines(page)).texts.length).toBe(3);
  const { more } = await state(page);
  expect(more).toBeGreaterThan(0);
  let before = await visibleLines(page);
  for (let i = 0; i < 6; i++) {
    expect(before.current).toBe(Math.min(i, 1));
    await page.keyboard.type(`${before.texts[before.current]} `);
    await page.waitForTimeout(260);
    const now = await visibleLines(page);
    expect(now.texts).toHaveLength(3);
    const scrolled = i === 0 ? 0 : 1;
    expect(now.texts.slice(0, 3 - scrolled)).toEqual(before.texts.slice(scrolled));
    before = now;
  }
  expect((await state(page)).more).toBeGreaterThan(more);
  expect((await state(page)).keys.every((k) => k.correct)).toBe(true);
});

test("a key pressed with no field focused brings focus back and counts once", async ({ page }) => {
  await open(page, "text=short&focus=off");
  await expect(page.locator(".stage")).toHaveClass(/stage--away/);
  await page.keyboard.type("th");
  await expect(page.locator(".stage-field")).toBeFocused();
  await expect(page.locator(".stage")).not.toHaveClass(/stage--away/);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Backspace");
  await page.locator("#button").focus();
  await page.keyboard.type("he");
  expect((await state(page)).keys.map((k) => k.key)).toEqual(["t", "h", "Backspace", "h", "e"]);
});

test("another field keeps its keys, and a focused button keeps its space", async ({ page }) => {
  await open(page, "text=short");
  await page.locator("#other").focus();
  await page.keyboard.type("hello");
  await expect(page.locator("#other")).toHaveValue("hello");
  await page.locator("#button").focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#button")).toBeFocused();
  expect((await state(page)).keys).toEqual([]);
});

test("a click on the words puts focus in the field and backspace still works", async ({ page }) => {
  await open(page, "text=short&focus=off");
  await page.locator(".stage-view").click({ position: { x: 5, y: 20 } });
  await page.keyboard.type("tx");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Backspace");
  await expect(page.locator(".stage-bad")).toHaveCount(0);
});

const pause = (page: Page, paused = true) =>
  page.evaluate((p) => window.harness.stage.setPaused(p), paused);

test("a pause ignores keys, stops the clock, and the run goes on where it was", async ({
  page,
}) => {
  await openStill(page, "text=clock&seconds=4");
  const left = page.locator(".stage-count > :nth-child(2)");
  await page.keyboard.type("star");
  await page.clock.runFor(1600);
  await expect(left).toHaveText("3");
  await pause(page);
  await page.keyboard.type("t wi");
  expect((await state(page)).keys).toHaveLength(4);
  await page.clock.runFor(30_000);
  await pause(page, false);
  // Closed, it still waits for a key.
  await page.clock.runFor(30_000);
  expect((await state(page)).finishes).toBe(0);
  await expect(left).toHaveText("3");
  await expect(page.locator(".stage-ok")).toHaveCount(4);
  await expectCaretOn(page, "start", 4);
  await page.keyboard.type("t");
  await page.clock.runFor(2300);
  await expect(left).toHaveText("1");
  expect((await state(page)).finishes).toBe(0);
  await page.clock.runFor(200);
  const { finishes, result } = await state(page);
  expect(finishes).toBe(1);
  expect(result?.duration).toBe(4000);
  expect(result?.samples).toHaveLength(4);
});

test("after a pause the numbers move on at the full second", async ({ page }) => {
  await openStill(page, "text=clock&seconds=4");
  const left = page.locator(".stage-count > :nth-child(2)");
  await page.keyboard.type("s");
  await page.clock.runFor(990);
  await pause(page);
  await pause(page, false);
  await page.keyboard.type("t");
  await page.clock.runFor(20);
  await expect(left).toHaveText("3");
});

test("after a pause Backspace goes on with the run too", async ({ page }) => {
  await openStill(page, "text=clock&seconds=4");
  await page.keyboard.type("stx");
  await page.clock.runFor(1000);
  await pause(page);
  await page.clock.runFor(5000);
  await pause(page, false);
  await page.keyboard.press("Backspace");
  await expect(page.locator(".stage-bad")).toHaveCount(0);
  await page.clock.runFor(2900);
  expect((await state(page)).finishes).toBe(0);
  await page.clock.runFor(200);
  const { finishes, result } = await state(page);
  expect(finishes).toBe(1);
  expect(result?.duration).toBe(4000);
});

test("a run whose time was up before the pause ends, and is not lost", async ({ page }) => {
  await openStill(page, "text=clock&seconds=1");
  await page.keyboard.type("star");
  // Time passes, but no timer gets its turn.
  await page.evaluate(() => {
    const now = performance.now.bind(performance);
    performance.now = () => now() + 1500;
    window.harness.stage.setPaused(true);
  });
  const { finishes, result } = await state(page);
  expect(finishes).toBe(1);
  expect(result?.duration).toBe(1000);
});

test("another size during a pause leaves the caret and the letters as they were", async ({
  page,
}) => {
  await open(page);
  const text = (await page.locator("#stage-text").textContent()) ?? "";
  // Far enough that the first line has left the view.
  const upTo = text.indexOf("change") + 3;
  await page.keyboard.type(`${text.slice(0, upTo - 1)}#`);
  await pause(page);
  await page.evaluate(() => document.documentElement.style.setProperty("--type-size", "2.6rem"));
  await expectCaretOn(page, "change", 3);
  await pause(page, false);
  await expect(page.locator(".stage-bad")).toHaveText(["a"]);
  await page.keyboard.press("Backspace");
  await page.keyboard.type("ange w");
  await expect(page.locator(".stage-bad")).toHaveCount(0);
  await expectCaretOn(page, "while", 1);
});

const veiled = (page: Page) => page.locator('[data-veil="hidden"]');
/** Marked and still readable. */
const marked = (page: Page) => page.locator('[data-veil="shown"]');

test("the letters to come are marked before the first key, and hidden from it on", async ({
  page,
}) => {
  await open(page, "hidden=4");
  await expect(marked(page)).toHaveText([..."peop"]);
  await expect(marked(page).first()).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await expect(marked(page).first()).not.toHaveCSS("text-decoration-color", "rgba(0, 0, 0, 0)");
  await page.keyboard.type("p");
  await expect(marked(page)).toHaveCount(0);
  await expect(veiled(page)).toHaveText([..."eopl"]);
  await expect(veiled(page).first()).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await page.keyboard.type("eop");
  // Spaces do not count.
  await expect(veiled(page)).toHaveText([..."leof"]);
  await expect(page.locator(".stage-ok").last()).not.toHaveCSS("color", "rgba(0, 0, 0, 0)");
  const line = (await page.locator(".stage-line").first().textContent())?.trim() ?? "";
  await page.keyboard.type(line.slice(4));
  const second = (await page.locator(".stage-line").nth(1).textContent()) ?? "";
  await expect(veiled(page)).toHaveText([...second.replaceAll(" ", "").slice(0, 4)]);
});

test("with a clock, letters stay hidden while more words come in", async ({ page }) => {
  await open(page);
  // Four words to begin with, so the first line is drawn again at once.
  await page.evaluate(() => {
    const { stage, texts } = window.harness;
    if (texts.clock) stage.load({ ...texts.clock, hidden: 6 });
  });
  await expect(marked(page)).toHaveText([..."startw"]);
  await page.keyboard.type("start ");
  await expect(veiled(page)).toHaveText([..."withfe"]);
  await page.keyboard.type("with few words people");
  await expect(veiled(page)).toHaveText([..."oftent"]);
});

test("a miss shows the letters until the word is left", async ({ page }) => {
  await open(page, "hidden=8");
  await page.keyboard.type("pe");
  await expect(veiled(page)).toHaveText([..."opleofte"]);
  await page.keyboard.type("x");
  await expect(veiled(page)).toHaveCount(0);
  await expect(marked(page)).toHaveCount(8);
  await page.keyboard.press("Backspace");
  await page.keyboard.type("opl");
  await expect(veiled(page)).toHaveCount(0);
  await page.keyboard.type("e o");
  await expect(veiled(page)).toHaveText([..."ftenthin"]);
});

test("a space too early leaves the word, so the next one stays hidden", async ({ page }) => {
  await open(page, "hidden=3");
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(60_000);
  await page.keyboard.type("peo ");
  await expect(veiled(page)).toHaveText([..."oft"]);
  await expect(marked(page)).toHaveCount(0);
  await page.keyboard.type("o");
  await expect(veiled(page)).toHaveText([..."fte"]);
  // A miss and a wait still show the word they happen in.
  await page.keyboard.type("x");
  await expect(marked(page)).toHaveText([..."ten"]);
  await page.keyboard.type(" ");
  await expect(veiled(page)).toHaveText([..."thi"]);
  await page.clock.runFor(1000);
  await expect(marked(page)).toHaveText([..."thi"]);
});

test("a wait shows the letters, and with hidden ones a pause goes back to the start", async ({
  page,
}) => {
  await open(page, "hidden=3");
  await page.keyboard.type("pe");
  await expect(veiled(page)).toHaveCount(3);
  await expect(veiled(page)).toHaveCount(0, { timeout: 3000 });
  await expect(marked(page)).toHaveText([..."opl"]);
  await page.keyboard.type("ople o");
  await expect(veiled(page)).toHaveText([..."fte"]);
  await page.evaluate(() => window.harness.stage.setPaused(true));
  await expect(veiled(page)).toHaveCount(0);
  await expect(marked(page)).toHaveText([..."peo"]);
});

test("letters a text trains are marked until they are typed", async ({ page }) => {
  await open(page, "text=targets");
  const hot = page.locator(".stage-word", { hasText: "think" }).locator(".stage-hot");
  await expect(hot).toHaveText(["t", "h"]);
  await page.keyboard.type("people often t");
  await expect(hot).toHaveText(["h"]);
});

test("accents, input methods and pasted text", async ({ page }) => {
  await open(page, "text=short");
  const cdp = await page.context().newCDPSession(page);
  const compose = (text: string) =>
    cdp.send("Input.imeSetComposition", { text, selectionStart: 1, selectionEnd: 1 });
  // A dead key shows a lone accent first: only the finished letter is a keystroke.
  await compose("´");
  await cdp.send("Input.insertText", { text: "é" });
  expect((await state(page)).keys).toEqual([{ key: "é", correct: false }]);
  await page.keyboard.press("Backspace");
  // A phone keyboard rewrites the whole word with every tap.
  await compose("t");
  await compose("tj");
  await compose("t");
  await compose("th");
  await cdp.send("Input.insertText", { text: "the" });
  await expect(page.locator(".stage-ok")).toHaveText(["t", "h", "e"]);
  await page.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>(".stage-field");
    field?.dispatchEvent(
      new InputEvent("beforeinput", {
        inputType: "insertFromPaste",
        data: " cat",
        cancelable: true,
      }),
    );
  });
  await expect(page.locator(".stage-ok")).toHaveCount(3);
});

test("live numbers follow the setting, and Tab and Escape are left alone", async ({ page }) => {
  await open(page, "text=lines");
  await expect(page.locator(".stage-live")).toContainText("00/67");
  await page.keyboard.type("people often think", { delay: 70 });
  await expect(page.locator(".stage-pad")).toHaveText("0");
  await expect(page.locator(".stage-speed--on")).toBeVisible();
  await page.evaluate(() => {
    const { settings } = window.harness;
    settings.set({ ...settings.get(), live: false, caret: "block" });
  });
  await expect(page.locator(".stage-live")).toBeHidden();
  const prevented = await page.evaluate(() =>
    ["Tab", "Escape"].map(
      (key) =>
        !document
          .querySelector(".stage-field")
          ?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
    ),
  );
  expect(prevented).toEqual([false, false]);
});

test("a narrower window relays the lines and keeps the run", async ({ page }) => {
  await open(page);
  await page.keyboard.type("people often thinx ab");
  await page.setViewportSize({ width: 400, height: 740 });
  await expect(page.locator(".stage-bad")).toHaveText(["k"]);
  await expect(page.locator(".stage-ok")).toHaveCount(17);
  await expectCaretOn(page, "about", 2);
});

const marker = (page: Page) => page.locator(".stage-marker");

/** How many letters the marker is past a letter, and whether it is on that letter's line. */
const pastLetter = (page: Page, inWord: string, pos: number) =>
  page.evaluate(
    ([text, n]) => {
      const mark = document.querySelector(".stage-marker")?.getBoundingClientRect();
      const home = [...document.querySelectorAll(".stage-word")].find((w) =>
        w.textContent?.startsWith(text),
      );
      const target = home?.children[n]?.getBoundingClientRect();
      const line = home?.parentElement?.getBoundingClientRect();
      if (!mark || !target || !line) throw new Error("no marker or no such letter");
      return {
        letters: (mark.left - target.left) / target.width,
        sameLine: Math.abs(mark.top - line.top) < 1,
      };
    },
    [inWord, pos] as const,
  );
/** A frame can be 16 ms old, which is less than a tenth of a letter at 60 words a minute. */
const expectMarkerAt = async (page: Page, inWord: string, pos: number, share = 0) => {
  const { letters, sameLine } = await pastLetter(page, inWord, pos);
  expect(sameLine).toBe(true);
  expect(Math.abs(letters - share)).toBeLessThan(0.12);
};

// 60 words a minute are five characters a second.
test("the marker waits for the first key, then keeps its speed through letters and spaces", async ({
  page,
}) => {
  await openStill(page, "pace=60");
  await page.clock.runFor(5000);
  await expectMarkerAt(page, "people", 0);
  await page.keyboard.type("p");
  await page.clock.runFor(1000);
  await expectMarkerAt(page, "people", 5);
  await page.clock.runFor(1100);
  await expectMarkerAt(page, "often", 3, 0.5);
  // Extra letters move what follows, and the marker with it.
  await page.keyboard.type("eople oftenxxx");
  await page.clock.runFor(900);
  await expectMarkerAt(page, "think", 2);
});

test("the marker changes line without crossing words and hides below the view", async ({
  page,
}) => {
  await openStill(page, "pace=60&text=lines");
  const lines = (await page.locator(".stage-line").allTextContents()).map((l) => l.trim());
  const firstLength = (lines[0]?.length ?? 0) + 1;
  const [second = ""] = lines[1]?.split(" ") ?? [];
  await page.keyboard.type("p");
  await page.clock.runFor((firstLength - 2) * 200);
  const box = async () => (await marker(page).boundingBox()) ?? { x: 0, y: 0 };
  const end = await box();
  const seen = [];
  for (let i = 0; i < 40; i++) {
    await page.clock.runFor(16);
    seen.push(await box());
  }
  expect(seen.at(-1)?.y).toBeGreaterThan(end.y);
  for (const { x, y } of seen) {
    if (y === end.y) expect(x).toBeGreaterThanOrEqual(end.x);
    else expect((await pastLetter(page, second, 0)).letters).toBeLessThan(2);
  }

  const view = await page.locator(".stage-view").boundingBox();
  const top = (await page.locator(".stage-line").first().boundingBox())?.y;
  await expect(marker(page)).toBeInViewport();
  await page.clock.runFor(lines.join(" ").length * 200);
  expect((await box()).y).toBeGreaterThanOrEqual((view?.y ?? 0) + (view?.height ?? 0) - 1);
  await expect(marker(page)).not.toBeInViewport();
  expect((await page.locator(".stage-line").first().boundingBox())?.y).toBe(top);
});

test("the marker scrolls away with its line when the typist is ahead", async ({ page }) => {
  await openStill(page, "pace=10&text=lines");
  const lines = await page.locator(".stage-line").allTextContents();
  await page.keyboard.type(`${lines[0]?.trim()} ${lines[1]?.trim()} `);
  await expect(marker(page)).toBeInViewport();
  await page.keyboard.type(`${lines[2]?.trim()} `);
  await page.clock.runFor(800);
  await expect(marker(page)).not.toBeInViewport();
});

for (const still of ["glide off", "reduced motion"]) {
  test(`with ${still} the marker steps from letter to letter`, async ({ page }) => {
    if (still === "reduced motion") await page.emulateMedia({ reducedMotion: "reduce" });
    await openStill(page, `pace=60${still === "glide off" ? "&glide=off" : ""}`);
    await page.keyboard.type("p");
    for (const [wait, pos] of [
      [100, 0],
      [80, 0],
      [40, 1],
      [150, 1],
      [50, 2],
    ] as const) {
      await page.clock.runFor(wait);
      const { letters } = await pastLetter(page, "people", pos);
      expect(Math.abs(letters)).toBeLessThan(0.01);
    }
  });
}

test("the marker stops at the end of the text and goes when the run is over", async ({ page }) => {
  await openStill(page, "pace=600&text=short");
  await page.keyboard.type("t");
  await page.clock.runFor(1000);
  await expectMarkerAt(page, "sat", 2, 1);
  await page.keyboard.type("hexx cat sa");
  await page.clock.runFor(100);
  await expectMarkerAt(page, "sat", 2, 1);
  await page.keyboard.type("t");
  expect((await state(page)).finishes).toBe(1);
  await expect(marker(page)).toBeHidden();
});

test("a pause sends the marker back, and another width and a new text leave it where it belongs", async ({
  page,
}) => {
  await openStill(page, "pace=60");
  await page.keyboard.type("p");
  await page.clock.runFor(2000);
  const lines = await page.locator(".stage-line").allTextContents();
  await page.setViewportSize({ width: 400, height: 740 });
  await expect(page.locator(".stage-line").first()).not.toHaveText(lines[0] ?? "");
  await expectMarkerAt(page, "often", 3);
  await page.clock.runFor(1000);
  await expectMarkerAt(page, "think", 2);

  await page.evaluate(() => window.harness.stage.setPaused(true));
  await expectMarkerAt(page, "people", 0);
  await page.evaluate(() => window.harness.stage.setPaused(false));
  await page.clock.runFor(1000);
  await expectMarkerAt(page, "people", 0);
  await page.keyboard.type("p");
  await page.clock.runFor(1000);
  await expectMarkerAt(page, "people", 5);

  await page.evaluate(() => {
    const { stage, texts } = window.harness;
    if (texts.short) stage.load({ ...texts.short, pace: 60 });
  });
  await expect(marker(page)).toHaveCount(1);
  await expectMarkerAt(page, "the", 0);
  await page.evaluate(() => {
    const { stage, texts } = window.harness;
    if (texts.short) stage.load(texts.short);
  });
  await expect(marker(page)).toHaveCount(0);
});

test("only a run with a marker asks for frames, and only until it ends", async ({ page }) => {
  // With smooth typing off nothing else moves.
  await openStill(page, "text=short&glide=off");
  await page.evaluate(() => {
    const ask = window.requestAnimationFrame;
    Object.assign(window, { frames: 0 });
    window.requestAnimationFrame = (then) => {
      (window as unknown as { frames: number }).frames++;
      return ask(then);
    };
  });
  const framesIn = async (time: number) => {
    await page.evaluate(() => Object.assign(window, { frames: 0 }));
    await page.clock.runFor(time);
    return page.evaluate(() => (window as unknown as { frames: number }).frames);
  };
  await page.keyboard.type("the ");
  await expect(marker(page)).toHaveCount(0);
  expect(await framesIn(500)).toBe(0);

  await page.evaluate(() => {
    const { stage, texts } = window.harness;
    if (texts.short) stage.load({ ...texts.short, pace: 60 });
  });
  expect(await framesIn(500)).toBe(0);
  await page.keyboard.type("the ");
  expect(await framesIn(500)).toBeGreaterThan(20);
  await page.keyboard.type("cat sat");
  await page.clock.runFor(20);
  expect(await framesIn(500)).toBe(0);
});

for (const query of ["", "pace=60", "hidden=5"]) {
  test(`ordinary keys read no layout${query && `, with ${query}`}`, async ({ page }) => {
    await page.addInitScript(() => {
      const reads: string[] = [];
      Object.assign(window, { reads });
      const watch = (proto: object, names: readonly string[]) => {
        for (const name of names) {
          const old = Object.getOwnPropertyDescriptor(proto, name);
          if (!old) throw new Error(`cannot watch ${name}`);
          const spy = (fn: (...args: unknown[]) => unknown) =>
            function (this: unknown, ...args: unknown[]) {
              reads.push(name);
              return fn.apply(this, args);
            };
          Object.defineProperty(
            proto,
            name,
            old.get ? { ...old, get: spy(old.get) } : { ...old, value: spy(old.value) },
          );
        }
      };
      const box = ["Width", "Height", "Left", "Top"];
      watch(
        HTMLElement.prototype,
        box.map((b) => `offset${b}`).concat("offsetParent", "innerText", "focus"),
      );
      watch(
        Element.prototype,
        box
          .flatMap((b) => [`client${b}`, `scroll${b}`])
          .concat("getBoundingClientRect", "getClientRects", "scrollIntoView", "checkVisibility"),
      );
      watch(Range.prototype, ["getBoundingClientRect", "getClientRects"]);
      watch(window, ["getComputedStyle"]);
    });
    await open(page, query);
    await page.waitForTimeout(300);
    const log = () =>
      page.evaluate(() => {
        const w = window as unknown as { reads: string[] };
        return w.reads.splice(0);
      });
    expect((await log()).length).toBeGreaterThan(0);

    const text = await page.evaluate(() => window.harness.texts.lines?.words.join(" ") ?? "");
    await page.keyboard.type(text.slice(0, 300), { delay: 5 });
    expect(await log()).toEqual([]);
    // What the query asked for was really there.
    if (query === "pace=60") {
      await expect(marker(page)).not.toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
    }
    if (query === "hidden=5") await expect(veiled(page).first()).toBeAttached();
  });
}
