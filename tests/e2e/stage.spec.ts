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

test("pause ignores keys and sends a run back to its start", async ({ page }) => {
  await open(page, "text=clock&seconds=1");
  await page.keyboard.type("star");
  await page.evaluate(() => window.harness.stage.setPaused(true));
  await page.keyboard.type("t wi");
  expect((await state(page)).keys).toHaveLength(4);
  await expect(page.locator(".stage-ok")).toHaveCount(0);
  await page.waitForTimeout(1200);
  expect((await state(page)).finishes).toBe(0);
  await page.evaluate(() => window.harness.stage.setPaused(false));
  await page.keyboard.type("start");
  await expect(page.locator(".stage-ok")).toHaveCount(5);
  expect((await state(page)).starts).toBe(2);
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

test("ordinary keys read no layout", async ({ page }) => {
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
  await open(page);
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
});
