import { expect, type Page, test } from "@playwright/test";

const GRACE_MS = 400;

interface Drawn {
  readonly left: number;
  readonly right: number;
  readonly at: readonly [number, number][];
}

const calls = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { calls: string[] }).calls);

/** Opens a case and waits until its keys are live. */
async function open(page: Page, name: string): Promise<void> {
  await page.goto(`/harness/results.html?case=${name}`);
  await expect(page.locator(".results")).toBeVisible();
  await page.waitForTimeout(GRACE_MS + 50);
}

/** Counted once: they leave by themselves, so an assertion that waits would always come true. */
const sparksNow = (page: Page): Promise<number> => page.locator(".results-sparks").count();

test("a rich run shows speed, the numbers behind it and what to train", async ({ page }) => {
  await open(page, "rich");
  await expect(page.locator(".results-speed")).toHaveText("72 wpm");
  await expect(page.locator("h1")).toContainText("short of your best");
  const stats = page.locator(".results-stats");
  await expect(stats).toContainText("accuracy95.5%");
  await expect(stats).toContainText("176 right, 6 wrong, 1 extra, 2 missed");
  await expect(page.locator(".results-grams li")).toHaveCount(5);
  await expect(page.locator(".results-grams")).toContainText(/\d+ to \d+ ms/);
  await expect(page.getByRole("button", { name: "practise these" })).toBeVisible();
});

test("every key does what is written beside it", async ({ page }) => {
  await open(page, "rich");
  for (const key of ["Tab", "Enter", "r", "R", "t", "w"]) await page.keyboard.press(key);
  expect(await calls(page)).toEqual(["next", "next", "repeat", "repeat", "train", "weak spots"]);
});

test("the last keystrokes of the run do nothing", async ({ page }) => {
  await page.goto("/harness/results.html?case=rich");
  const heard = await page.evaluate(async () => {
    const w = window as unknown as { calls: string[]; mount: () => void };
    const press = (key: string) =>
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    w.mount();
    for (const key of ["t", "r", "Enter", "w"]) press(key);
    const early = [...w.calls];
    await new Promise((done) => setTimeout(done, 450));
    press("t");
    return { early, late: w.calls };
  });
  expect(heard).toEqual({ early: [], late: ["train"] });
});

test("keys do nothing under an open dialog, with a modifier, or on Escape", async ({ page }) => {
  await open(page, "rich");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+r");
  await page.evaluate(() => {
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.textContent = "menu";
    document.body.append(dialog);
  });
  for (const key of ["t", "Enter", "Tab"]) await page.keyboard.press(key);
  expect(await calls(page)).toEqual([]);
  await page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    if (dialog) dialog.hidden = true;
  });
  await page.keyboard.press("t");
  expect(await calls(page)).toEqual(["train"]);
});

test("a screen that left the page hears nothing, and a new one hears each key once", async ({
  page,
}) => {
  await page.goto("/harness/results.html?case=rich");
  await page.evaluate(() => document.querySelector(".results")?.remove());
  await page.waitForTimeout(GRACE_MS + 50);
  await page.keyboard.press("t");
  expect(await calls(page)).toEqual([]);
  await page.evaluate(() => {
    const { mount } = window as unknown as { mount: () => void };
    mount();
    mount();
  });
  await page.waitForTimeout(GRACE_MS + 50);
  await page.keyboard.press("t");
  expect(await calls(page)).toEqual(["train"]);
});

test("the readout follows the pointer and the arrow keys", async ({ page }) => {
  await open(page, "rich");
  const legend = page.locator(".results-legend");
  await expect(legend).toHaveText(/net 72\s*raw 75\s*mistakes 8/);
  await page.keyboard.press("ArrowRight");
  await expect(legend).toContainText("at 1 s");
  await page.keyboard.press("ArrowRight");
  await expect(legend).toContainText("at 2 s");
  await expect(page.locator(".results-chart [aria-live]")).toContainText("2 s: net");

  const box = await page.locator(".results-plot").boundingBox();
  if (!box) throw new Error("no plot");
  await page.mouse.move(box.x + box.width * (25 / 29), box.y + 40);
  await expect(legend).toContainText("mistakes 3");
  await expect(legend).toContainText("at 26 s");
  await page.mouse.move(2, 2);
  await expect(legend).toHaveText(/mistakes 8/);
});

test("Shift+Tab walks back to the controls, and Enter then presses the one in focus", async ({
  page,
}) => {
  await open(page, "rich");
  await page.getByRole("button", { name: "practise these" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "weak spots" })).toBeFocused();
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual(["weak spots"]);
});

test("the speed is readable while the line still draws", async ({ page }) => {
  await page.goto("/harness/results.html?case=rich");
  const state = await page.locator(".results").evaluate((el) => ({
    drawing: el.getAnimations({ subtree: true }).length > 0,
    speed: getComputedStyle(el.querySelector(".results-wpm") ?? el).opacity,
  }));
  expect(state).toEqual({ drawing: true, speed: "1" });
});

test("reduced motion shows the finished chart at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/harness/results.html?case=rich");
  // base.css leaves 0.01 ms transitions behind, so only keyframe animations count.
  const moving = await page
    .locator(".results")
    .evaluate(
      (el) => el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation).length,
    );
  expect(moving).toBe(0);
  await page.goto("/harness/results.html?case=best");
  await expect(page.locator(".results-stats")).toBeVisible();
  expect(await sparksNow(page)).toBe(0);
});

test("a run with targets says how each of them did", async ({ page }) => {
  await open(page, "targets");
  await expect(page.locator("h2")).toHaveText("what you trained");
  await expect(page.locator(".results-verdict")).toHaveText("4 of 6 got easier.");
  const items = page.locator(".results-grams li");
  await expect(items).toHaveCount(6);
  await expect(items.nth(0)).toContainText("14 ms faster");
  await expect(items.nth(4)).toContainText("not in this run");
  await expect(items.nth(5)).toContainText("still learning");
});

test("targets that got worse are not dressed up", async ({ page }) => {
  await open(page, "worse");
  await expect(page.locator(".results-verdict")).toContainText("None got easier this time.");
  await expect(page.locator(".results-verdict")).toContainText("aim for no misses");
});

test("a personal best is said in words with the margin", async ({ page }) => {
  await open(page, "best");
  await expect(page.locator("h1")).toContainText(/Your best yet, by [\d.]+ wpm\./);
});

test("a best and a reached goal throw sparks along the line, and then they are gone", async ({
  page,
}) => {
  // Written down as it is drawn: by the time a slow machine looks, it may be over.
  await page.addInitScript(() => {
    const drawn = { left: Number.POSITIVE_INFINITY, right: 0, at: [] as [number, number][] };
    const { moveTo } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.moveTo = function (x, y) {
      drawn.left = Math.min(drawn.left, x);
      drawn.right = Math.max(drawn.right, x);
      drawn.at.push([x, y]);
      moveTo.call(this, x, y);
    };
    Object.assign(window, { drawn });
  });
  for (const name of ["best", "push-reached"]) {
    await page.goto(`/harness/results.html?case=${name}`);
    const box = await page.locator(".results-lines").boundingBox();
    if (!box) throw new Error("no chart");
    const drawn = () => page.evaluate(() => (window as unknown as { drawn: Drawn }).drawn);
    await expect.poll(async () => (await drawn()).right).toBeGreaterThan(box.x + box.width);
    expect((await drawn()).left).toBeLessThan(box.x + box.width / 4);
    await expect(page.locator(".results-sparks")).toHaveCount(0);
    // They land on the axis: many touch it, and over the chart none falls through.
    const floor = box.y + box.height;
    const over = (await drawn()).at.filter(([x]) => x > box.x + 1 && x < box.x + box.width - 1);
    expect(over.filter(([, y]) => Math.abs(y - floor) < 1).length).toBeGreaterThan(20);
    expect(over.filter(([, y]) => y > floor + 1)).toEqual([]);
  }
});

test("no other run throws sparks, nor the first few of a kind", async ({ page }) => {
  for (const name of ["rich", "first", "early-best", "push-missed", "push-loose"]) {
    await page.goto(`/harness/results.html?case=${name}`);
    await expect(page.locator(".results-stats")).toBeVisible();
    expect(await sparksNow(page), name).toBe(0);
  }
});

test("sparks are in nobody's way", async ({ page }) => {
  await open(page, "best");
  // Forced, or the click would wait until nothing lies over the button.
  await page.getByRole("button", { name: "repeat" }).click({ force: true });
  await page.keyboard.press("w");
  expect(await calls(page)).toEqual(["repeat", "weak spots"]);
});

test("a spotless run is told so", async ({ page }) => {
  await open(page, "perfect");
  await expect(page.locator("h1")).toContainText("Not one mistake.");
});

test("the first run ever says what comes next and offers no training yet", async ({ page }) => {
  await open(page, "first");
  await expect(page.locator("h1")).toContainText("This is the one to beat.");
  await expect(page.locator("h2")).toHaveText("still learning your typing");
  await expect(page.getByRole("button", { name: "practise these" })).toHaveCount(0);
  await page.keyboard.press("t");
  expect(await calls(page)).toEqual([]);
});

const lead = (page: Page) => page.locator("h1");
const follows = (page: Page) => page.locator(".results-follows");
const onward = (page: Page) => page.locator(".results-actions button").first();
/** The first line and the big number say the same speed, and "reached" only when it is enough. */
async function agrees(page: Page): Promise<void> {
  const [, how, wpm, goal] =
    /Goal (reached|missed): (\d+) wpm, goal (\d+)/.exec((await lead(page).textContent()) ?? "") ??
    [];
  await expect(page.locator(".results-wpm")).toHaveText(wpm ?? "a speed");
  expect(how).toBe(Number(wpm) >= Number(goal) ? "reached" : "missed");
}

test("a push that was reached leads with the goal, and an easy run follows", async ({ page }) => {
  await open(page, "push-reached");
  await expect(lead(page)).toHaveText(/^Goal reached: \d+ wpm, goal 76\. push 25, english$/);
  await agrees(page);
  await expect(follows(page)).toHaveText("An easy run comes next, with no marker.");
  await expect(onward(page)).toContainText("next, an easy run");
  await expect(page.locator(".results")).toContainText("did not learn from this run");
  await expect(page.locator(".results")).not.toContainText(/your best|weakest/);
  await page.keyboard.press("t");
  expect(await calls(page)).toEqual([]);
});

test("a missed push says how far off it was and brings the same words", async ({ page }) => {
  await open(page, "push-missed");
  await expect(lead(page)).toContainText("goal 76. You finished 1.4 s behind the marker.");
  await agrees(page);
  await expect(follows(page)).toHaveText("The same words come again, try 2 of 3.");
  await expect(onward(page)).toContainText("same words again");
  await expect(page.getByRole("button", { name: "repeat" })).toHaveCount(0);
  for (const key of ["Tab", "r"]) await page.keyboard.press(key);
  expect(await calls(page)).toEqual(["next", "next"]);
});

test("after the third miss an easy run follows", async ({ page }) => {
  await open(page, "push-last");
  await expect(lead(page)).toContainText("goal 76. You finished 0.6 s behind the marker.");
  await expect(follows(page)).toContainText("Three tries are enough for these words.");
  await expect(onward(page)).toContainText("next, an easy run");
});

test("ahead of the marker but too slow without the mistyped words is a miss", async ({ page }) => {
  await open(page, "push-loose");
  await expect(lead(page)).toContainText("Goal missed: ");
  await expect(lead(page)).toContainText("You beat the marker, but mistakes cost you 9 words.");
  await agrees(page);
});

test("a screen reader hears the goal, the outcome and what follows", async ({ page }) => {
  await open(page, "push-missed");
  const screen = page.getByRole("region", { name: "Results" });
  await expect(screen).toBeFocused();
  await expect(screen).toHaveAccessibleDescription(
    /^Goal missed: \d+ wpm, goal 76\. You finished 1\.4 s behind the marker\. push 25, english The same words come again, try 2 of 3\.$/,
  );
});

test("the ordinary turns of adapt and push read like any run", async ({ page }) => {
  for (const [name, next] of [
    ["easy", "next, push to 78 wpm"],
    ["ordinary", "next, train weak spots"],
    ["passage", "next passage"],
  ] as const) {
    await open(page, name);
    await expect(lead(page)).toContainText("short of your best");
    await expect(page.locator("h2")).toHaveText("weakest now");
    await expect(onward(page)).toContainText(next);
  }
});

test("a steady text says once that nothing stands out", async ({ page }) => {
  await open(page, "steady");
  await expect(page.getByText(/nothing stands out/i)).toHaveCount(1);
  await expect(page.locator(".results-verdict")).toContainText("Adapt found no weak spot to train");
  await expect(onward(page)).toContainText("next, ordinary text");
});

test("one short run is not enough to say that nothing is weak", async ({ page }) => {
  await open(page, "little-known");
  await expect(page.locator("h2")).toHaveText("still learning your typing");
});

test("no weak spots is said as good news with a next step", async ({ page }) => {
  await open(page, "no-weak-spots");
  await expect(page.locator("h2")).toHaveText("no weak spots");
  await expect(page.locator(".results-verdict")).toContainText("longer word list");
});

test("very short and empty runs explain the missing chart", async ({ page }) => {
  for (const name of ["short", "nothing"]) {
    await open(page, name);
    await expect(page.locator(".results-chart")).toHaveCount(0);
    await expect(page.locator(".results-no-chart")).toBeVisible();
    await page.keyboard.press("ArrowLeft");
  }
  await expect(page.locator("h1")).toContainText("Nothing to measure");
});

for (const width of [360, 768, 1440]) {
  test(`nothing spills sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const name of [
      "rich",
      "targets",
      "long",
      "short",
      "perfect",
      "push-last",
      "push-loose",
      "easy",
      "steady",
    ]) {
      await open(page, name);
      const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(spill, name).toBeLessThanOrEqual(0);
    }
  });
}
