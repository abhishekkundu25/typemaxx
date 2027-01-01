import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { slowAtTh } from "./typists.ts";

const screen = (page: Page) => page.locator("#app");
const words = async (page: Page) => (await page.locator("#stage-text").textContent()) ?? "";
const about = (page: Page) => page.locator(".app-about");

async function open(
  page: Page,
  settings: object = { mode: "words", count: 10 },
  shows = ".stage-line",
) {
  await page.addInitScript((s) => {
    if (localStorage.getItem("fettle:settings") === null) {
      localStorage.setItem("fettle:settings", JSON.stringify(s));
    }
  }, settings);
  await page.goto("/");
  await expect(page.locator(shows).first()).toBeVisible();
}

/** Types the text on screen. `slow` pairs take longer, the way a real weakness does. */
async function run(page: Page, slow: readonly string[] = []) {
  const text = await words(page);
  let sent = 0;
  for (let i = 1; i < text.length; i++) {
    if (!slow.includes(text.slice(i - 1, i + 1))) continue;
    await page.keyboard.type(text.slice(sent, i), { delay: 12 });
    await page.waitForTimeout(110);
    sent = i;
  }
  await page.keyboard.type(text.slice(sent), { delay: 12 });
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  // The results ignore the tail of the run.
  await page.waitForTimeout(450);
}

test("a first visit types at once, and ends in a result", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await expect(page.locator(".app-notice")).toContainText("Just type");
  await page.keyboard.type((await words(page)).slice(0, 5));
  await expect(screen(page)).toHaveClass(/app--typing/);
  await expect(page.locator(".app-foot")).toHaveCSS("opacity", "0");
  await page.keyboard.press("Tab");
  await expect(page.locator(".app-foot")).toHaveCSS("opacity", "1");
  await run(page);
  await expect(page.locator(".results-standing")).toContainText("Your first run of this kind");
  await expect(page.locator(".results-standing")).toContainText("words 10, english");
  await page.keyboard.press("Tab");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  expect(errors).toEqual([]);
});

test("it learns a slow pair, trains it in adapt, and drills exactly it", async ({ page }) => {
  test.slow();
  // The same words every time. In some texts nearly every h follows a t, and then h is as slow.
  await page.addInitScript(() => {
    let seed = 1;
    Math.random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
  });
  await open(page, { mode: "words", count: 100, words: "english" });
  for (let i = 0; i < 2; i++) {
    await run(page, ["th"]);
    if (i === 0) await page.keyboard.press("Tab");
  }
  await expect(page.locator(".results-gram").first()).toHaveText("th");

  await page.keyboard.press("Escape");
  await page.keyboard.type("adapt");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await expect(about(page).locator(".app-target").first()).toHaveText("th");
  const adapted = (await words(page)).split(" ");
  expect(adapted.filter((w) => w.includes("th")).length).toBeGreaterThan(15);

  await page.locator(".app-weak").click();
  await page.keyboard.type("th");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect(about(page)).toContainText("drill");
  const drill = (await words(page)).split(" ");
  expect(drill[0]).toBe("th");
  expect(drill[1]).not.toBe("th");
  expect(drill.every((w) => w.includes("th"))).toBe(true);

  await page.keyboard.press("Shift+Tab");
  await expect(about(page)).toContainText("adapt");
});

/** Ordinary runs so fast that a marker just above them ends a short text in seconds. */
const FAST = Array.from({ length: 5 }, (_, i) => ({
  when: i + 1,
  label: "words 10, english",
  wpm: 300,
  raw: 300,
  accuracy: 1,
  consistency: 0.9,
  duration: 2000,
}));
const store = (page: Page, key: string, value: unknown) =>
  page.addInitScript(
    ([k, v]) => {
      if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    },
    [`fettle:${key}`, JSON.stringify(value)] as const,
  );
const finish = async (page: Page, delay: number) => {
  await page.keyboard.type(await words(page), { delay });
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.waitForTimeout(450);
};
/** Does something from the Escape menu by its name. */
const wish = async (page: Page, name: string) => {
  await page.keyboard.press("Escape");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
};

test("adapt takes turns: training, ordinary text, training", async ({ page }) => {
  await store(page, "model", slowAtTh());
  await open(page, { mode: "adapt", count: 10 });
  await expect(about(page).locator(".app-target").first()).toHaveText("th");
  // A new text on the same turn.
  await page.keyboard.press("Tab");
  await expect(about(page).locator(".app-target").first()).toHaveText("th");
  await finish(page, 12);
  await expect(page.locator(".results-label")).toHaveText("adapt 10, english");
  await page.getByRole("button", { name: "next, ordinary text" }).click();
  await expect(about(page)).toContainText("ordinary text");
  await expect(about(page).locator(".app-target")).toHaveCount(0);
  await finish(page, 12);
  await expect(page.locator(".results-label")).toHaveText("words 10, english");
  await page.keyboard.press("Tab");
  await expect(about(page)).not.toContainText("ordinary text");
});

test("push finds the speed first, then sets a marker just above it", async ({ page }) => {
  await open(page, { mode: "push", count: 10 });
  await expect(about(page)).toContainText("type at your usual speed");
  await expect(page.locator(".stage-marker")).toHaveCount(0);
  await finish(page, 25);
  await expect(page.locator(".results-label")).toHaveText("words 10, english");
  await page.getByRole("button", { name: /next, push to \d+ wpm/ }).click();
  await expect(about(page)).toContainText(/stay ahead of \d+ wpm/);
  await expect(page.locator(".stage-marker")).toBeInViewport();
});

test("a push gives the same words three times, then an easy run", async ({ page }) => {
  test.slow();
  await store(page, "history", FAST);
  await open(page, { mode: "push", count: 10 });
  const first = await words(page);
  for (const attempt of [2, 3]) {
    await finish(page, 55);
    await expect(page.locator(".results-follows")).toContainText(`try ${attempt} of 3`);
    await page.keyboard.press("Tab");
    await expect(about(page)).toContainText(`try ${attempt} of 3`);
    expect(await words(page)).toBe(first);
    // Restarting is not another try.
    await page.keyboard.press("Tab");
    await expect(about(page)).toContainText(`try ${attempt} of 3`);
    expect(await words(page)).toBe(first);
  }
  await finish(page, 55);
  await expect(page.locator(".results-follows")).toContainText("Three tries are enough");
  await page.keyboard.press("Tab");
  await expect(about(page)).toContainText("easy run");
  expect(await words(page)).not.toBe(first);
  // Mistakes were invited, so nothing was learned.
  expect(await page.evaluate(() => localStorage.getItem("fettle:model"))).toBeNull();
});

test("rushing ahead of the marker with mistakes is a miss, the same words typed well are not", async ({
  page,
}) => {
  test.slow();
  await store(
    page,
    "history",
    FAST.map((r) => ({ ...r, wpm: 60, raw: 60 })),
  );
  await open(page, { mode: "push", count: 10 });
  await expect(about(page)).toContainText("stay ahead of 62 wpm");
  const text = await words(page);
  // Six words of ten with a wrong first letter, far quicker than the marker.
  const spoilt = text
    .split(" ")
    .map((word, i) => (i < 6 ? `${word[0] === "x" ? "y" : "x"}${word.slice(1)}` : word))
    .join(" ");
  await page.keyboard.type(spoilt, { delay: 90 });
  const first = page.locator(".results-standing");
  await expect(first).toContainText(/Goal missed: \d+ wpm, goal 62\. You beat the marker/);
  await expect(first).toContainText("mistakes cost you 6 words.");
  await page.waitForTimeout(450);
  await page.keyboard.press("Tab");
  await expect(about(page)).toContainText("try 2 of 3");
  await page.keyboard.type(text, { delay: 90 });
  await expect(first).toContainText(/Goal reached: \d+ wpm, goal 62\./);
});

test("a try waits behind the weak spots, and other settings start a new push", async ({ page }) => {
  await store(page, "history", FAST);
  await open(page, { mode: "push", count: 10 });
  await finish(page, 55);
  await page.keyboard.press("w");
  await expect(screen(page)).toHaveAttribute("data-screen", "weak spots");
  await page.keyboard.press("Escape");
  await expect(about(page)).toContainText("try 2 of 3");
  await wish(page, "25");
  await page.keyboard.press("Escape");
  await expect(about(page)).toContainText("stay ahead of 302 wpm");
  await expect(about(page)).not.toContainText("try");
  expect((await words(page)).split(" ")).toHaveLength(25);
});

test("ahead hides letters, more of them after a clean run, or as many as are set", async ({
  page,
}) => {
  await open(page, { mode: "ahead", quoteLength: "short" });
  await expect(about(page)).toContainText("3 letters hidden, auto");
  await expect(about(page)).toContainText("the underlined letters vanish as you type");
  const first = await words(page);
  await page.keyboard.type(first.slice(0, 3), { delay: 12 });
  await expect(page.locator('[data-veil="hidden"]').first()).toBeAttached();
  await page.keyboard.type(first.slice(3), { delay: 12 });
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.waitForTimeout(450);
  await expect(page.locator(".results-standing")).toContainText(
    "3 letters hidden, and you kept up.",
  );
  await expect(page.locator(".results-label")).toHaveText("ahead short, 3 hidden");
  await expect(page.locator(".results-follows")).toHaveText("No word had to come back.");
  // Mistakes from memory say nothing about the fingers.
  expect(await page.evaluate(() => localStorage.getItem("fettle:model"))).toBeNull();
  await page.getByRole("button", { name: "next, 4 letters hidden" }).click();
  await expect(about(page)).toContainText("4 letters hidden, auto");

  await wish(page, "hidden 6");
  await page.keyboard.press("Escape");
  await expect(about(page)).toContainText("6 letters hidden");
  await expect(about(page)).not.toContainText("auto");
  await finish(page, 12);
  await page.keyboard.press("Tab");
  await expect(about(page)).toContainText("6 letters hidden");
});

test("a click on ahead shows at once what it will do", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Escape");
  await page.locator('[data-row="mode"]').getByText("ahead", { exact: true }).click();
  // With the menu still open, before any key.
  await expect(page.locator('[data-veil="shown"]')).toHaveCount(3);
  await expect(about(page)).toContainText("the underlined letters vanish as you type");
});

test("everything can be done with the mouse alone", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  const tool = (name: RegExp) => page.locator(".app-tools").getByRole("button", { name });
  const mode = (name: string) =>
    page.getByRole("navigation", { name: "Mode" }).getByRole("button", { name });
  const first = await words(page);
  /** A hand on the mouse moves it before it clicks. */
  const reach = async () => {
    await page.mouse.move(300, 300);
    await page.mouse.move(320, 310, { steps: 3 });
  };

  // In the middle of a run the buttons are away, and a move of the mouse brings them back.
  await page.keyboard.type(first.slice(0, 4));
  await expect(page.locator(".app-tools")).toHaveCSS("opacity", "0");
  await reach();
  await expect(page.locator(".app-tools")).toHaveCSS("opacity", "1");
  await tool(/start over/).click();
  expect(await words(page)).toBe(first);
  await expect(page.locator(".stage-ok")).toHaveCount(0);
  await tool(/new words/).click();
  await expect.poll(() => words(page)).not.toBe(first);
  // The next key goes into the words, not into the button.
  await page.keyboard.type((await words(page)).charAt(0));
  await expect(page.locator(".stage-ok")).toHaveCount(1);
  await reach();

  for (const name of ["quote", "ahead", "adapt", "time", "words"]) {
    await mode(name).click();
    await expect(mode(name)).toHaveAttribute("aria-current", "true");
    await expect(about(page)).toContainText(name);
  }
  await finish(page, 12);
  for (const button of await page.locator(".results-actions button").all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  await mode("quote").click();
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await expect(about(page)).toContainText("quote");

  await page.getByRole("button", { name: "menu" }).click();
  await page.locator('[data-theme="nord"]').click();
  await page.getByRole("button", { name: "close" }).click();
  await expect(page.locator("dialog.menu")).toBeHidden();
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(46, 52, 64)");
  await page.locator(".app-weak").click();
  await expect(screen(page)).toHaveAttribute("data-screen", "weak spots");
});

test("start over keeps the words, also from the keyboard", async ({ page }) => {
  await open(page);
  const first = await words(page);
  await page.keyboard.type(first.slice(0, 5));
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator(".stage-ok")).toHaveCount(0);
  expect(await words(page)).toBe(first);
});

test("in your own text the button goes on to the next passage", async ({ page }) => {
  await store(page, "custom", { text: "One two three four. ".repeat(10).trim(), at: 0 });
  await open(page, { mode: "custom", count: 10 });
  await expect(about(page)).toContainText("passage 1 of");
  await page.getByRole("button", { name: /next passage/ }).click();
  await expect(about(page)).toContainText("passage 2 of");
  await page.getByRole("button", { name: /start over/ }).click();
  await expect(about(page)).toContainText("passage 2 of");
});

test("your own text: chosen, pasted, typed on after a reload, exported and erased", async ({
  page,
}) => {
  await open(page);
  await wish(page, "custom");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-screen", "your text");
  const field = page.getByRole("textbox", { name: "Your text" });
  await expect(field).toBeFocused();
  const own = Array.from({ length: 5 }, (_, i) => `This is \u201csentence\u201d number ${i}.`);
  await field.fill(own.join("\n"));

  // Another count does not cost what was pasted.
  for (const count of ["25", "10"]) {
    await page.locator(".app-menu").click();
    await page.keyboard.type(count);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await expect(field).toHaveValue(own.join("\n"));
  }

  await field.press("ControlOrMeta+Enter");
  await expect(about(page)).toContainText("passage 1 of 3");
  const first = await words(page);
  expect(first).toBe('This is "sentence" number 0. This is "sentence" number 1.');
  await page.keyboard.press("Tab");
  expect(await words(page)).toBe(first);
  await finish(page, 5);
  await page.keyboard.press("r");
  expect(await words(page)).toBe(first);
  await finish(page, 5);
  await page.reload();
  await expect(about(page)).toContainText("passage 2 of 3");

  const downloading = page.waitForEvent("download");
  await wish(page, "export");
  const file = await (await downloading).path();
  await wish(page, "erase");
  await page.keyboard.press("Enter");
  await expect(page.locator(".app-notice")).toContainText("erased");
  expect(await page.evaluate(() => localStorage.getItem("fettle:custom"))).toBe(
    '{"text":"","at":0}',
  );
  const choosing = page.waitForEvent("filechooser");
  await wish(page, "import");
  await (await choosing).setFiles(file);
  await expect(about(page)).toContainText("passage 2 of 3");
});

test("custom without a text asks for one, and going back means words", async ({ page }) => {
  await store(page, "settings", { mode: "custom", count: 10 });
  await page.goto("/");
  await expect(screen(page)).toHaveAttribute("data-screen", "your text");
  await page.getByRole("button", { name: "back" }).click();
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await expect(about(page)).toContainText("words");
});

test("escape opens and closes the menu on the test and on the results", async ({ page }) => {
  await open(page);
  const menu = page.locator("dialog.menu");
  const toggle = async () => {
    await page.keyboard.press("Escape");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  };
  await toggle();
  await page.keyboard.type((await words(page)).slice(0, 8));
  await toggle();
  await page.keyboard.type((await words(page)).slice(8), { delay: 12 });
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.waitForTimeout(450);
  await toggle();
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.keyboard.press("w");
  await expect(screen(page)).toHaveAttribute("data-screen", "weak spots");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await toggle();
  await page.keyboard.type((await words(page)).charAt(0));
  await expect(page.locator(".stage-ok")).toHaveCount(1);
});

test("the menu pauses a run, and a theme chosen in it changes nothing about that", async ({
  page,
}) => {
  await page.clock.install({ time: 0 });
  await open(page, { mode: "time", seconds: 15 });
  await page.clock.pauseAt(60_000);
  const text = await words(page);
  const right = page.locator(".stage-ok");
  const typed = text.slice(0, 12).replaceAll(" ", "").length;
  await page.keyboard.type(text.slice(0, 12));
  await page.clock.runFor(5000);
  await wish(page, "nord");
  await page.clock.runFor(60_000);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.menu")).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("fettle:settings"))).toContain("nord");
  await expect(right).toHaveCount(typed);
  await expect(page.locator(".stage-count > :nth-child(2)")).toHaveText("10");
  // By mouse, where the focus comes back from the button.
  await page.locator(".app-menu").click();
  await page.clock.runFor(60_000);
  await page.keyboard.press("Escape");
  await page.keyboard.type(text.slice(12, 14));
  await expect(screen(page)).toHaveClass(/app--typing/);
  await expect(right).toHaveCount(text.slice(0, 14).replaceAll(" ", "").length);
  await page.clock.runFor(9900);
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await page.clock.runFor(200);
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
});

test("other words chosen in the menu begin a new run", async ({ page }) => {
  await open(page);
  await page.keyboard.type((await words(page)).slice(0, 8));
  await wish(page, "punct");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.menu")).toBeHidden();
  await expect(page.locator(".stage-ok, .stage-bad")).toHaveCount(0);
  await expect(page.locator('.stage[data-phase="ready"]')).toBeVisible();
});

test("time in the menu is not in the result", async ({ page }) => {
  await page.clock.install({ time: 0 });
  await open(page, { mode: "words", count: 10 });
  await page.clock.pauseAt(60_000);
  const text = await words(page);
  await page.keyboard.type(text.slice(0, 12));
  await page.clock.runFor(4000);
  await page.keyboard.press("Escape");
  await page.clock.runFor(60_000);
  await page.keyboard.press("Escape");
  await page.clock.runFor(60_000);
  await page.keyboard.type(text.slice(12, 20));
  await page.clock.runFor(4000);
  await page.keyboard.type(text.slice(20));
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  const [saved] = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("fettle:history") ?? "[]"),
  );
  expect(saved.duration).toBe(8000);
});

test("push without a marker is paused like any other run", async ({ page }) => {
  await open(page, { mode: "push", count: 10 });
  await expect(page.locator(".stage-marker")).toHaveCount(0);
  await page.keyboard.type((await words(page)).slice(0, 4));
  const right = await page.locator(".stage-ok").count();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.menu")).toBeHidden();
  await expect(page.locator(".stage-ok")).toHaveCount(right);
});

test("a run cannot end as the kind chosen while its words are still loading", async ({ page }) => {
  let deliver = () => {};
  const held = new Promise<void>((done) => {
    deliver = done;
  });
  await page.route(/english-5k/, async (route) => {
    await held;
    await route.continue();
  });
  await open(page, { mode: "words", count: 10 });
  const text = await words(page);
  await page.keyboard.type(text.slice(0, -1));
  await wish(page, "5k");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.menu")).toBeHidden();
  await page.keyboard.type(text.slice(-1));
  await page.waitForTimeout(100);
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  deliver();
  await expect(page.locator("#stage-text")).not.toHaveText(text);
  await expect(page.locator(".stage-ok, .stage-bad")).toHaveCount(0);
  await page.keyboard.type((await words(page)).charAt(0));
  await expect(page.locator(".stage-ok")).toHaveCount(1);
});

test("an accent still waiting for its letter does not get typed by the menu", async ({ page }) => {
  await open(page);
  await page.keyboard.type((await words(page)).slice(0, 3));
  const right = await page.locator(".stage-ok").count();
  const keys = await page.context().newCDPSession(page);
  await keys.send("Input.imeSetComposition", { text: "´", selectionStart: 1, selectionEnd: 1 });
  await page.mouse.move(300, 300);
  await page.mouse.move(310, 310);
  await page.locator(".app-menu").click();
  await expect(page.locator("dialog.menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.menu")).toBeHidden();
  await expect(page.locator(".stage-bad, .stage-extra")).toHaveCount(0);
  await expect(page.locator(".stage-ok")).toHaveCount(right);
});

test("a run whose time is up as the menu opens leaves its results with the focus", async ({
  page,
}) => {
  await open(page, { mode: "time", seconds: 15 });
  await page.keyboard.type((await words(page)).slice(0, 5));
  await page.evaluate(() => {
    const now = performance.now.bind(performance);
    performance.now = () => now() + 20_000;
  });
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.menu")).toBeVisible();
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.menu")).toBeHidden();
  await expect(page.locator(".results")).toBeFocused();
});

for (const mode of ["push", "ahead"]) {
  test(`in ${mode} the menu sends the run back to its first word`, async ({ page }) => {
    // With runs to go by, so that push has a marker.
    await store(page, "history", FAST);
    await open(page, { mode, count: 10 });
    const text = await words(page);
    await page.keyboard.type(text.slice(0, 8));
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.menu")).toBeHidden();
    await expect(page.locator(".stage-ok")).toHaveCount(0);
    expect(await words(page)).toBe(text);
  });
}

test("a change in the menu shows behind it and survives a reload", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Escape");
  for (const wish of ["punct", "1k", "nord"]) {
    await page.keyboard.type(wish);
    await page.keyboard.press("Enter");
    if (wish === "punct") {
      // Enter steps a switch that was found by its name.
      await expect(about(page)).toContainText("punctuation");
    }
  }
  await expect(about(page)).toContainText("english 1k");
  await page.keyboard.press("Escape");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(46, 52, 64)");
  await page.reload();
  await expect(about(page)).toContainText("english 1k");
  await expect(about(page)).toContainText("punctuation");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(46, 52, 64)");
});

test("the parts of the summary open the menu on their setting", async ({ page }) => {
  await open(page);
  await about(page).getByRole("button", { name: "english" }).click();
  await expect(page.locator('dialog.menu [data-row="words"]')).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("the credits open in a new tab from the footer and from the menu", async ({ page }) => {
  const url = "https://github.com/abhishekkundu25/typemaxx#credits";
  await page
    .context()
    .route("https://github.com/**", (route) => route.fulfill({ body: "credits" }));
  await open(page);
  const fromFooter = page.waitForEvent("popup");
  await page.getByRole("link", { name: "credits" }).click();
  await expect(await fromFooter).toHaveURL(url);
  await page.keyboard.press("Escape");
  await page.keyboard.type("credits");
  const fromMenu = page.context().waitForEvent("page");
  await page.keyboard.press("Enter");
  await expect(await fromMenu).toHaveURL(url);
});

test("a mode chosen from the results is waiting when the menu closes", async ({ page }) => {
  await open(page);
  await run(page);
  await page.keyboard.press("Escape");
  await page.keyboard.type("quote");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.keyboard.press("Escape");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  await expect(about(page)).toContainText("quote");
  await expect(about(page)).toContainText(/, /);
});

test("repeat gives the same words, next gives others", async ({ page }) => {
  await open(page);
  const first = await words(page);
  await run(page);
  await page.keyboard.press("r");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  expect(await words(page)).toBe(first);
  await run(page);
  await expect(page.locator(".results-standing")).toContainText("best");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toHaveAttribute("data-screen", "test");
  expect(await words(page)).not.toBe(first);
});

test("mashed keys are shown but teach nothing", async ({ page }) => {
  await open(page);
  for (const word of (await words(page)).split(" ")) {
    await page.keyboard.type(`${"~".repeat(word.length)} `);
  }
  await expect(page.locator(".results-standing")).toContainText("Not counted");
  const kept = await page.evaluate(() => [
    localStorage.getItem("fettle:history"),
    localStorage.getItem("fettle:model"),
  ]);
  expect(kept).toEqual([null, null]);
});

test("data goes out to a file, is erased after a second ask, and comes back", async ({ page }) => {
  const weeks = [{ when: 1_700_000_000_000, over: { th: 142 } }];
  // A later version may store more than this one knows. It stays when a week is added.
  const later = weeks.map((week) => ({ ...week, mood: "calm" }));
  await store(page, "weeks", later);
  await store(page, "model", slowAtTh());
  await open(page);
  await run(page);
  const action = async (wish: string) => {
    await page.keyboard.press("Escape");
    await page.keyboard.type(wish);
    await page.keyboard.press("Enter");
  };
  const downloading = page.waitForEvent("download");
  await action("export");
  const file = await (await downloading).path();
  const saved = JSON.parse(await readFile(file, "utf8"));
  expect(saved.history).toHaveLength(1);
  // The run was the first in years, so its week is noted after the old one.
  const noted = () => page.evaluate(() => JSON.parse(localStorage.getItem("fettle:weeks") ?? ""));
  expect(saved.weeks).toEqual([
    ...weeks,
    { when: expect.any(Number), over: { th: expect.any(Number) } },
  ]);
  expect(await noted()).toEqual([...later, saved.weeks.at(-1)]);

  await action("erase");
  const runs = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("fettle:history") ?? "[]").length);
  expect(await runs()).toBe(1);
  await page.keyboard.press("Enter");
  await expect(page.locator(".app-notice")).toContainText("erased");
  expect(await runs()).toBe(0);
  expect(await noted()).toEqual([]);

  const choosing = page.waitForEvent("filechooser");
  await action("import");
  await (await choosing).setFiles(file);
  await expect(page.locator(".app-notice")).toContainText("Imported 1 run,");
  expect(await runs()).toBe(1);
  expect(await noted()).toEqual(saved.weeks);

  const again = page.waitForEvent("filechooser");
  await action("import");
  await (await again).setFiles({
    name: "x.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.locator(".app-notice")).toContainText("not a typemaxx export");
  expect(await runs()).toBe(1);
});

const notice = (page: Page) => page.locator(".app-notice");
const stored = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith("fettle:"))),
  );
async function importFile(page: Page, file: string | object) {
  const choosing = page.waitForEvent("filechooser");
  await wish(page, "import");
  await (await choosing).setFiles({
    name: "typemaxx.json",
    mimeType: "application/json",
    buffer: Buffer.from(typeof file === "string" ? file : JSON.stringify(file)),
  });
}
const sample = async (version: string): Promise<string> =>
  JSON.parse(await readFile(new URL(`../saved/${version}.json`, import.meta.url), "utf8")).file;
/** Leaves no room for another character. */
const fillStorage = (page: Page) =>
  page.evaluate(() => {
    let size = 1 << 21;
    for (let i = 0; size >= 1; i++) {
      try {
        localStorage.setItem(`full${i}`, "x".repeat(size));
      } catch {
        size >>= 1;
      }
    }
  });

/** Every message from now on, also one that is covered by the next. */
async function listen(page: Page) {
  await page.evaluate(() => {
    const line = document.querySelector(".app-notice");
    const said: (string | null)[] = [];
    Object.assign(window, { said });
    if (line) {
      new MutationObserver(() => said.push(line.textContent)).observe(line, { childList: true });
    }
  });
  return () => page.evaluate(() => (window as unknown as { said: string[] }).said);
}

const NOT_ALL_SAVED =
  "Imported, but this browser has no room left to save all of it. Keep the file.";

/** What somebody has who has been here for a while. */
const WEEKS = [{ when: 1_700_000_000_000, over: { th: 142 } }];
const OWN = { text: "One two three four. ".repeat(10).trim(), at: 4 };
async function openWithData(page: Page) {
  await store(page, "history", FAST);
  await store(page, "model", slowAtTh());
  await store(page, "weeks", WEEKS);
  await store(page, "custom", OWN);
  await open(page);
}

test("a file with a part missing or damaged changes nothing and says so", async ({ page }) => {
  await openWithData(page);
  const before = await stored(page);
  const whole = JSON.parse(await sample("v0.10.2"));
  for (const file of [
    { app: "typemaxx", version: 1 },
    { app: "typemaxx", version: 1, history: { a: 1 }, model: 5, settings: {} },
    { ...whole, history: [...whole.history, { ...whole.history[0], wpm: null }] },
    { ...whole, weeks: null },
  ]) {
    await importFile(page, file);
    await expect(notice(page)).toHaveText(
      "That file is not a typemaxx export, or a part of it is missing or cannot be read. Nothing was changed.",
    );
    expect(await stored(page)).toEqual(before);
    // A reload takes the notice away before the next file.
    await page.reload();
    await expect(page.locator(".stage-line").first()).toBeVisible();
    expect(await stored(page)).toEqual(before);
  }
});

test("a file from before there were weeks and own texts leaves those alone", async ({ page }) => {
  await openWithData(page);
  await importFile(page, await sample("v0.2"));
  await expect(notice(page)).toHaveText("Imported 4 runs, weak spots and settings.");
  await page.reload();
  const after = await stored(page);
  expect(JSON.parse(after["fettle:history"] ?? "")).toHaveLength(4);
  expect(JSON.parse(after["fettle:weeks"] ?? "")).toEqual(WEEKS);
  expect(JSON.parse(after["fettle:custom"] ?? "")).toEqual(OWN);
});

test("a run that finds no room is not lost in silence", async ({ page }) => {
  await open(page);
  await fillStorage(page);
  await run(page);
  await expect(notice(page)).toHaveText(
    "This browser has no room left, so the latest is not saved. Export your data from the menu.",
  );
});

test("a pasted text that finds no room is not lost in silence", async ({ page }) => {
  await open(page);
  await fillStorage(page);
  await wish(page, "your text");
  await page.getByRole("textbox", { name: "Your text" }).fill(OWN.text);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(about(page)).toContainText("passage 1 of");
  await expect(notice(page)).toHaveText(
    "This browser has no room left, so your text is not saved. Export your data from the menu.",
  );
});

test("a setting that finds no room is not lost in silence", async ({ page }) => {
  await open(page);
  await fillStorage(page);
  await page.getByRole("button", { name: "quote", exact: true }).click();
  await expect(notice(page)).toHaveText(
    "This browser has no room left, so this change is not saved. Export your data from the menu.",
  );
});

test("without room, nothing is missed of what was taken away", async ({ page }) => {
  // All settings are stored already, so another mode takes no more room.
  const { settings } = JSON.parse(await sample("v0.10.2"));
  await open(page, { ...settings, mode: "custom", vim: false }, ".custom-buttons");
  await fillStorage(page);
  const field = page.getByRole("textbox", { name: "Your text" });
  await field.fill(OWN.text);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(notice(page)).toContainText("your text is not saved");
  const said = await listen(page);
  await page.getByRole("button", { name: "change text" }).click();
  await field.fill("");
  await page.getByRole("button", { name: /remove my text/ }).click();
  await expect(about(page)).not.toContainText("passage");
  await wish(page, "erase");
  await page.keyboard.press("Enter");
  await expect(notice(page)).toHaveText("Everything is erased. This is a fresh start.");
  expect((await said()).filter((words) => words.includes("no room"))).toEqual([]);
});

test("a place in a text that finds no room does not pass for the text", async ({ page }) => {
  await store(page, "custom", { ...OWN, at: 8 });
  await open(page, { mode: "custom", count: 10 });
  await expect(about(page)).toContainText("passage 2 of");
  await fillStorage(page);
  // From word 8 to word 16: one character more.
  await page.getByRole("button", { name: /next passage/ }).click();
  await expect(about(page)).toContainText("passage 3 of");
  await expect(notice(page)).toHaveText(
    "This browser has no room left, so your place in your text is not saved. Export your data from the menu.",
  );
});

for (const part of ["settings", "custom", "weeks"]) {
  test(`an import that finds no room for its ${part} does not say that all is well`, async ({
    page,
  }) => {
    const file = JSON.parse(await sample("v0.10.2"));
    file.settings = { ...file.settings, mode: "words", vim: false };
    // The rest is there already, so it takes no more room than it has.
    for (const key of ["settings", "model", "history", "custom", "weeks"]) {
      if (key !== part) await store(page, key, file[key]);
    }
    await open(page);
    await fillStorage(page);
    await importFile(page, file);
    await expect(notice(page)).toHaveText(NOT_ALL_SAVED);
  });
}

test("a list that will not load does not cover the warning about an import", async ({ page }) => {
  await page.route(/english-5k/, (route) => route.abort());
  await open(page);
  await fillStorage(page);
  const said = await listen(page);
  const file = JSON.parse(await sample("v0.10.2"));
  await importFile(page, { ...file, settings: { mode: "words", words: "english 5k" } });
  // The line above the words names the list once it is given up.
  await expect(about(page)).toContainText("english 5k");
  expect((await said()).filter((words) => words !== "")).toEqual([NOT_ALL_SAVED]);
});

test("blocked storage and a list that will not load do not stop the typing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("blocked");
      },
    });
  });
  await page.route(/english-5k/, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.type("5k");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-notice")).toContainText("could not be loaded");
  const [first = ""] = (await words(page)).split(" ");
  await page.keyboard.type(first);
  await expect(page.locator(".stage-ok")).toHaveCount(first.length);
});

test("feedback opens a new issue in a new tab, from the footer and from the menu", async ({
  page,
}) => {
  const url = "https://github.com/abhishekkundu25/typemaxx/issues/new";
  await page.context().route("https://github.com/**", (route) => route.fulfill({ body: "issue" }));
  await open(page);
  const footer = page.waitForEvent("popup");
  await page.getByRole("link", { name: "feedback" }).click();
  await expect(await footer).toHaveURL(url);
  const menu = page.waitForEvent("popup");
  await wish(page, "feedback");
  await expect(await menu).toHaveURL(url);
});

test("Enter on a link in the footer opens it, and a click leaves the keys to the screen", async ({
  page,
}) => {
  await page.context().route("https://github.com/**", (route) => route.fulfill({ body: "issue" }));
  await open(page);
  await run(page);
  const link = page.getByRole("link", { name: "feedback" });
  const clicked = page.waitForEvent("popup");
  await link.click();
  await (await clicked).close();
  await expect(link).not.toBeFocused();
  const entered = page.waitForEvent("popup");
  await link.focus();
  await page.keyboard.press("Enter");
  await (await entered).close();
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
});

test("the drawn keyboard has every sign, and shows which Shift to hold", async ({ page }) => {
  // Every key with its lower and upper character. The hand that is free holds Shift.
  const left = "`~ 1! 2@ 3# 4$ 5% qQ wW eE rR tT aA sS dD fF gG zZ xX cC vV bB";
  const right = "6^ 7& 8* 9( 0) -_ =+ yY uU iI oO pP [{ ]} \\| hH jJ kK lL ;: '\" nN mM ,< .> /?";
  // The clock stands still, so a lit key stays lit until it has been read.
  await page.clock.install({ time: 0 });
  await store(page, "custom", { text: `${left} ${right} end`, at: 0 });
  await open(page, { mode: "custom", count: 100, keyboard: true });
  await page.clock.pauseAt(60_000);
  const board = page.locator(".app-test .keyboard");
  const lit = board.locator(".is-pressed").filter({ visible: true });
  for (const [keys, shift] of [
    [left, "right"],
    [right, "left"],
  ] as const) {
    for (const [lower = "", upper = ""] of keys.split(" ")) {
      const cap = /[a-z]/.test(lower) ? lower : upper + lower;
      await page.keyboard.type(lower);
      await expect(lit).toHaveText([cap]);
      await page.keyboard.type(upper);
      await expect(lit.and(board.locator(".keyboard-shift"))).toHaveClass(
        new RegExp(`shift-${shift}`),
      );
      await expect(lit.and(board.locator(":not(.keyboard-shift)"))).toHaveText([cap]);
      await page.keyboard.type(" ");
    }
  }
  await page.clock.runFor(200);
  await expect(lit).toHaveCount(0);
});

test("the keyboard to pick weak letters on stays plain", async ({ page }) => {
  await open(page);
  await run(page);
  await page.locator(".app-weak").click();
  const board = page.locator(".insights .keyboard");
  await expect(board.locator(".keyboard-key").first()).toHaveText("1");
  await expect(board.locator(".keyboard-shift, .keyboard-upper")).toHaveCount(0);
});

test("on a phone the notice stands above the links", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await open(page);
  const notice = await page.locator(".app-notice").boundingBox();
  const link = await page.getByRole("link", { name: "feedback" }).boundingBox();
  if (!notice || !link) throw new Error("no footer");
  expect(notice.y + notice.height).toBeLessThanOrEqual(link.y);
});

test("the drawn keyboard lights the key that was pressed", async ({ page }) => {
  await open(page, { mode: "words", count: 10, keyboard: true });
  const first = (await words(page)).charAt(0);
  await expect(page.locator(".app-test .keyboard")).toBeVisible();
  await page.keyboard.press(first);
  await expect(page.locator(".keyboard .is-pressed")).toHaveText(first);
});

// 1057 is the narrowest page with the modes in the top bar.
for (const width of [360, 768, 1057, 1440]) {
  test(`nothing spills sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { mode: "words", count: 10, keyboard: true, sound: "creamy" });
    const spill = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await spill()).toBe(0);
    await run(page);
    expect(await spill()).toBe(0);
    await page.keyboard.press("w");
    expect(await spill()).toBe(0);
  });
}

const VIM = { mode: "words", count: 10, vim: true };
const top = (page: Page) => page.evaluate(() => Math.round(scrollY));

test("vim keys leave the typing alone", async ({ page }) => {
  await store(page, "custom", { text: "hjkl gg G /q hjkl", at: 0 });
  await open(page, { ...VIM, mode: "custom" });
  await page.keyboard.type("hjkl gg G /");
  await expect(page.locator(".stage-ok")).toHaveCount(8);
  await expect(page.locator(".stage-bad")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "menu" })).toBeVisible();
  await page.keyboard.press("q");
  await expect(page.getByRole("dialog", { name: "menu" })).toBeHidden();
  await page.keyboard.type("q");
  await expect(page.locator(".stage-ok")).toHaveCount(9);
  await expect(page.locator(".stage-bad")).toHaveCount(0);
});

test("vim keys on the results: h and l read the chart, j and k scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 500 });
  await open(page, { ...VIM, count: 25 });
  await page.keyboard.type(await words(page), { delay: 25 });
  await expect(screen(page)).toHaveAttribute("data-screen", "results");
  await page.waitForTimeout(450);
  const at = page.locator(".results-when");
  await page.keyboard.press("l");
  const first = await at.textContent();
  expect(first).toMatch(/^at /);
  await page.keyboard.press("l");
  const second = await at.textContent();
  expect(second).not.toBe(first);
  await page.keyboard.press("h");
  await expect(at).toHaveText(first ?? "");

  await page.keyboard.down("j");
  const once = await top(page);
  expect(once).toBeGreaterThan(0);
  await page.keyboard.down("j");
  await page.keyboard.up("j");
  expect(await top(page)).toBeGreaterThan(once);
  await page.keyboard.press("k");
  expect(await top(page)).toBe(once);
  await page.keyboard.press("Control+j");
  expect(await top(page)).toBe(once);
  await page.keyboard.press("w");
  await expect(screen(page)).toHaveAttribute("data-screen", "weak spots");
});

test("vim keys on the statistics: the stretch, the runs on the line, and the hints", async ({
  page,
}) => {
  const day = 86_400_000;
  const now = Date.UTC(2026, 11, 24, 20);
  await page.clock.setFixedTime(now);
  const runs = Array.from({ length: 60 }, (_, i) => ({ ...FAST[0], when: now - (60 - i) * day }));
  await store(page, "history", runs);
  await open(page, VIM);
  await page.getByRole("button", { name: "statistics", exact: true }).click();
  await page.getByRole("button", { name: "month", exact: true }).click();
  const title = page.locator(".statistics-when h2");
  const latest = await title.textContent();
  await page.keyboard.press("h");
  await expect(title).not.toHaveText(latest ?? "");
  await page.keyboard.press("l");
  await expect(title).toHaveText(latest ?? "");

  // On the line itself, from run to run.
  await page.getByRole("slider").focus();
  const said = page.locator(".statistics-when p");
  await page.keyboard.press("h");
  await expect(said).toContainText("300 wpm");
  const last = await title.textContent();
  await page.keyboard.press("h");
  await expect(title).not.toHaveText(last ?? "");
  await page.keyboard.press("G");
  await expect(title).toHaveText(last ?? "");
  await page.keyboard.press("j");
  expect(await top(page)).toBeGreaterThan(0);

  const earlier = page.locator(".statistics-choice", { hasText: "earlier" });
  await expect(earlier).toHaveText("earlierh", { useInnerText: true });
  await page.locator(".app-menu").click();
  await page.keyboard.type("/vim");
  await page.keyboard.press("Enter");
  await expect(earlier).toHaveText("earlier←", { useInnerText: true });
  await page.keyboard.press("Escape");
  await title.click();
  await page.keyboard.press("h");
  await expect(title).toHaveText(latest ?? "");
});

test("in the field for your text, vim keys are letters", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await open(page, VIM);
  await page.keyboard.press("Escape");
  await page.keyboard.type("/your text");
  await page.keyboard.press("Enter");
  const field = page.getByRole("textbox", { name: "Your text" });
  await expect(field).toBeFocused();
  await page.keyboard.type("hjkl gg G /q");
  await expect(field).toHaveValue("hjkl gg G /q");
  await page.locator(".custom-buttons button").last().focus();
  await page.evaluate(() => scrollTo(0, 0));
  await page.keyboard.press("j");
  expect(await top(page)).toBeGreaterThan(0);
  await expect(field).toHaveValue("hjkl gg G /q");
});
