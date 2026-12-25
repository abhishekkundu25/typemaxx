import { expect, type Page, test } from "@playwright/test";

const calls = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { calls: string[] }).calls);

async function open(page: Page, name: string): Promise<void> {
  await page.goto(`/harness/insights.html?case=${name}`);
  await expect(page.locator(".insights")).toBeVisible();
}

const hero = (page: Page) => page.locator(".insights-gram-hero");
const picks = (page: Page) => page.locator(".insights-picks");
const option = (page: Page, gram: string) =>
  page.locator(`[role="option"][aria-label^="${gram}, "]`);
/** What the app judges weak in this case, worst first. */
const weak = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { weak: string[] }).weak);
/** Long enough for the next letter to start a new search. */
const pause = (page: Page) => page.waitForTimeout(850);

test("opens on the worst weak spot", async ({ page }) => {
  await open(page, "rich");
  await expect(hero(page)).toHaveText((await weak(page))[0] ?? "");
});

test("the gram in focus shows its numbers", async ({ page }) => {
  await open(page, "rich");
  await page.keyboard.type("exp");
  await expect(hero(page)).toHaveText("exp");
  await expect(page.locator(".insights-cost")).toHaveText(
    "Costs you 201 ms more than your typical triple, every time.",
  );
  await expect(page.locator(".insights-facts")).toContainText("431 ms, was 489");
  await expect(page.locator(".insights-facts")).toContainText("58 ms faster");
  await expect(page.locator(".insights-facts")).toContainText("18%, 1 in 6");
});

test("a gram says what it costs in everyday English, and one that costs nothing does not", async ({
  page,
}) => {
  await open(page, "rich");
  await option(page, "gh").hover();
  await expect(page.locator(".insights-everyday")).toHaveText(
    /^In everyday English that is about [\d.]+ s in every 1,000 characters\.$/,
  );
  await expect(option(page, "gh")).toHaveAttribute("aria-label", /in every 1,000 characters/);
  await open(page, "no-weak-spots");
  await expect(page.locator(".insights-everyday")).toBeEmpty();
});

test("letters show as heat on the keyboard", async ({ page }) => {
  await open(page, "rich");
  const heat = (gram: string) =>
    option(page, gram).evaluate((el) => Number(el.style.getPropertyValue("--heat")));
  expect(await heat("b")).toBeGreaterThan(await heat("y"));
  expect(await heat("y")).toBeGreaterThan(await heat("e"));
});

test("picking and starting a drill needs only the keyboard", async ({ page }) => {
  await open(page, "rich");
  await page.keyboard.type("mb");
  await expect(option(page, "mb")).toBeFocused();
  await expect(hero(page)).toHaveText("mb");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(option(page, "wh")).toBeFocused();
  await page.keyboard.press("Space");
  await pause(page);
  await page.keyboard.press("b");
  await expect(option(page, "b")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(picks(page)).toHaveText("mb wh b");
  await expect(option(page, "mb")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual(["drill mb wh b"]);
});

test("from the first screen, Enter picks the worst gram and Enter again drills it", async ({
  page,
}) => {
  await open(page, "rich");
  const [worst] = await weak(page);
  await page.keyboard.press("Enter");
  await expect(picks(page)).toHaveText(worst ?? "");
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual([`drill ${worst}`]);
});

test("arrows cross from the keyboard into the lists and back", async ({ page }) => {
  await open(page, "rich");
  await page.keyboard.press("b");
  await page.keyboard.press("ArrowDown");
  const inList = page.locator('.insights-grams [role="option"]:focus');
  await expect(inList).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator('.keyboard [role="option"]:focus')).toHaveCount(1);
});

test("the quick pick takes the worst five and clear drops them", async ({ page }) => {
  await open(page, "rich");
  await expect(page.getByRole("button", { name: "practise these" })).toBeDisabled();
  await page.keyboard.press("5");
  const worst = await weak(page);
  await expect(picks(page)).toHaveText(worst.join(" "));
  await expect(page.locator('[role="option"][aria-selected="true"]')).toHaveCount(worst.length);
  await page.keyboard.press("0");
  await expect(page.locator('[role="option"][aria-selected="true"]')).toHaveCount(0);
  await page.getByRole("button", { name: /worst/ }).click();
  await page.getByRole("button", { name: "practise these" }).click();
  expect(await calls(page)).toEqual([`drill ${worst.join(" ")}`]);
});

test("the mouse picks, unpicks and moves the subject", async ({ page }) => {
  await open(page, "rich");
  await option(page, "gr").hover();
  await expect(hero(page)).toHaveText("gr");
  await option(page, "gr").click();
  await option(page, "q").click();
  await expect(picks(page)).toHaveText("gr q");
  await option(page, "gr").click();
  await expect(picks(page)).toHaveText("q");
});

test("hot, picked and focused are three different signals", async ({ page }) => {
  await open(page, "rich");
  await page.keyboard.type("mb");
  await page.keyboard.press("Space");
  const look = (gram: string) =>
    option(page, gram).evaluate((el) => {
      const style = getComputedStyle(el);
      return { plate: style.backgroundColor, ring: style.outlineStyle };
    });
  await pause(page);
  const both = await look("mb");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(300);
  const [picked, focused, plain] = [await look("mb"), await look("wh"), await look("ju")];
  expect(both).toEqual({ plate: picked.plate, ring: "solid" });
  expect(picked.ring).toBe("none");
  expect(focused.ring).toBe("solid");
  expect(focused.plate).toBe(plain.plate);
  expect(picked.plate).not.toBe(plain.plate);
});

test("long lists show the worst first and the rest on request", async ({ page }) => {
  await open(page, "rich");
  const pairs = page.getByRole("listbox", { name: "pairs" });
  await expect(pairs.getByRole("option")).toHaveCount(24);
  await page.getByRole("button", { name: "show all 64" }).click();
  await expect(pairs.getByRole("option")).toHaveCount(64);
  await expect(pairs.getByRole("option").nth(24)).toBeFocused();
});

test("typing a gram finds it even where the list has not been opened yet", async ({ page }) => {
  await open(page, "many");
  await page.keyboard.type("zsz");
  await expect(option(page, "zsz")).toBeFocused();
  await expect(option(page, "zsz")).toBeInViewport();
});

test("Escape goes back, Backspace does not, and nothing is heard under an open dialog", async ({
  page,
}) => {
  await open(page, "rich");
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    dialog.id = "menu";
    dialog.textContent = "menu";
    document.body.append(dialog);
    dialog.showModal();
  });
  await page.keyboard.press("5");
  expect(await calls(page)).toEqual([]);
  await expect(page.locator('[aria-selected="true"]')).toHaveCount(0);
  await page.evaluate(() => document.querySelector("dialog")?.close());
  // A letter is corrected that way, and the page has to stay for it.
  await page.keyboard.type("tb");
  await page.keyboard.press("Backspace");
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("Escape");
  expect(await calls(page)).toEqual(["back"]);
});

test("before any run the page says how to fill it", async ({ page }) => {
  await open(page, "first");
  await expect(page.locator(".insights-lead")).toContainText("Type one run");
  await expect(page.locator('[role="option"]')).toHaveCount(0);
  await page.getByRole("button", { name: "back to typing" }).click();
  expect(await calls(page)).toEqual(["back"]);
});

test("thin data says what is still missing", async ({ page }) => {
  await open(page, "learning");
  await expect(page.locator(".insights-lead")).toContainText("Still learning from 2 runs");
  await open(page, "thin");
  await expect(page.locator(".insights")).toContainText("No pairs yet. They need a few more runs.");
});

test("without weak spots there is no worst to pick, but any gram still can be", async ({
  page,
}) => {
  await open(page, "no-weak-spots");
  await expect(page.getByText(/stands? out/)).toHaveCount(1);
  await expect(page.locator(".insights-verdict")).toContainText("Nothing stands out.");
  await page.keyboard.press("5");
  await expect(page.locator('[role="option"][aria-selected="true"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /worst/ })).toHaveCount(0);
  await option(page, "br").click();
  await expect(picks(page)).toHaveText("br");
});

test("with little typed so far, it says it is learning and not that nothing is weak", async ({
  page,
}) => {
  await open(page, "little-known");
  await expect(page.locator(".insights-verdict")).toContainText("Still learning your typing.");
  await expect(option(page, "e")).toBeVisible();
});

test("a narrow page shows what is typed after /", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 });
  await open(page, "rich&vim");
  const line = page.locator(".insights-keys");
  await expect(line).toBeHidden();
  await page.keyboard.type("/th");
  await expect(line).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(line).toBeHidden();
});

test("a pressed key lights on the drawn keyboard and goes out again", async ({ page }) => {
  await page.goto("/harness/insights.html?live");
  const lit = page.locator(".is-pressed");
  const press = (key: string, correct: boolean) =>
    page.evaluate(
      ([k, ok]) => {
        const w = window as unknown as {
          keyboard: { press(key: string, correct: boolean): void };
        };
        w.keyboard.press(k as string, ok as boolean);
        return document.querySelector(".is-pressed, .is-wrong")?.textContent;
      },
      [key, correct] as const,
    );
  expect(await press("H", true)).toBe("h");
  expect(await press("?", true)).toBe("/");
  expect(await press(" ", false)).toBe(" ");
  await expect(lit).toHaveCount(0);
  await expect(page.locator(".is-wrong")).toHaveCount(0);
  expect(await press("é", true)).toBeUndefined();
});

test("with vim keys letters move like the arrows, and no letter jumps to a gram", async ({
  page,
}) => {
  await open(page, "rich&vim");
  const at = page.locator('[role="option"]:focus');
  const label = () => at.getAttribute("aria-label");
  await page.keyboard.press("j");
  await expect(at).toHaveCount(1);
  for (const [letter, arrow, back] of [
    ["l", "ArrowRight", "ArrowLeft"],
    ["j", "ArrowDown", "ArrowUp"],
    ["h", "ArrowLeft", "ArrowRight"],
    ["k", "ArrowUp", "ArrowDown"],
  ] as const) {
    // From the middle of the lists, where every way is open.
    await option(page, "mb").focus();
    await page.keyboard.press(back);
    await page.keyboard.press(arrow);
    const start = await label();
    await page.keyboard.press(arrow);
    const there = await label();
    expect(there).not.toBe(start);
    await page.keyboard.press(back);
    await option(page, (start ?? "").split(",")[0] ?? "").focus();
    await page.keyboard.press(letter);
    expect(await label(), letter).toBe(there);
  }
  const before = await label();
  await page.keyboard.type("bxgz");
  expect(await label()).toBe(before);

  const all = page.locator('[role="option"]:visible');
  await page.keyboard.press("G");
  await expect(all.last()).toBeFocused();
  await expect(all.last()).toBeInViewport();
  await page.keyboard.type("gg");
  await expect(all.first()).toBeFocused();
  await page.keyboard.press("Space");
  await expect(all.first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(all.nth(1)).toBeFocused();
});

test("with vim keys / finds a gram by its letters, at any pace", async ({ page }) => {
  await page.clock.install({ time: 0 });
  await open(page, "rich&vim");
  const line = page.locator(".insights-keys");
  await expect(line).toHaveText("h j k l move, space picks, / finds", { useInnerText: true });
  await page.keyboard.down("/");
  await page.keyboard.down("/");
  await page.keyboard.up("/");
  await expect(line).toHaveText("type a gram, enter keeps, esc cancels");
  await page.keyboard.press("g");
  await page.clock.runFor(5000);
  await page.keyboard.press("h");
  await expect(option(page, "gh")).toBeFocused();
  await expect(line).toHaveText("finding “gh”, enter keeps, esc cancels");
  await page.keyboard.press("x");
  await expect(line).toHaveText("nothing starts with “ghx”, enter keeps, esc cancels");
  // It takes back a letter, and does not leave the page.
  await page.keyboard.press("Backspace");
  await expect(line).toHaveText("finding “gh”, enter keeps, esc cancels");
  await page.keyboard.press("Enter");
  await expect(picks(page)).toHaveClass(/insights-picks-none/);
  await page.keyboard.press("l");
  await expect(option(page, "gh")).not.toBeFocused();

  await page.keyboard.type("/mb");
  await page.keyboard.press("Space");
  await expect(picks(page)).toHaveText("mb");
  await page.keyboard.press("h");
  await expect(option(page, "mb")).not.toBeFocused();
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual(["drill mb"]);
});

test("Escape gives up a search and goes back to where it began", async ({ page }) => {
  await open(page, "rich&vim");
  await option(page, "gr").focus();
  await page.keyboard.type("/mb");
  await expect(option(page, "mb")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(option(page, "gr")).toBeFocused();
  expect(await calls(page)).toEqual([]);
  // The letters move again, and the next Escape is the way out.
  await page.keyboard.press("l");
  await expect(option(page, "gr")).not.toBeFocused();
  await page.keyboard.press("Escape");
  expect(await calls(page)).toEqual(["back"]);
});

test("in a search q is a letter, and outside it goes back", async ({ page }) => {
  await open(page, "rich&vim");
  const back = page.getByRole("button", { name: "back" });
  await expect(back).toHaveText("backq", { useInnerText: true });
  await page.keyboard.type("/q");
  await expect(option(page, "q")).toBeFocused();
  await expect(back).toHaveText("backesc", { useInnerText: true });
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("Enter");
  await page.keyboard.press("q");
  expect(await calls(page)).toEqual(["back"]);
});

test("Tab and a click elsewhere end a search, so Enter is the button's", async ({ page }) => {
  await open(page, "rich&vim");
  const line = page.locator(".insights-keys");
  const more = page.getByRole("button", { name: "show all 64" });
  for (const leave of [
    () => page.keyboard.press("Tab"),
    // Without the mouse: a click would press the button.
    () => more.focus(),
  ]) {
    await page.keyboard.type("/mb");
    await expect(line).toContainText("finding “mb”");
    await leave();
    await expect(more).toBeFocused();
    await expect(line).toHaveText("h j k l move, space picks, / finds", { useInnerText: true });
  }
  await page.keyboard.press("Enter");
  await expect(more).toBeHidden();
  // From one list into the next, too.
  await page.keyboard.type("/b");
  await expect(option(page, "b")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator('.insights-grams [role="option"]:focus')).toHaveCount(1);
  await expect(line).toHaveText("h j k l move, space picks, / finds", { useInnerText: true });
});

test("the hints say what the letters do, with vim keys and without", async ({ page }) => {
  await open(page, "rich");
  const line = page.locator(".insights-keys");
  await expect(line).toHaveText("arrows move, space picks", { useInnerText: true });
  await expect(picks(page)).toHaveText("Pick what to practise. Type a gram to find it.", {
    useInnerText: true,
  });
  await open(page, "rich&vim");
  await expect(picks(page)).toHaveText("Pick what to practise. Type / and a gram to find it.", {
    useInnerText: true,
  });
});

for (const width of [360, 768, 1440]) {
  test(`nothing spills or overlaps at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ["rich", "first", "thin", "uncertain"]) {
      await open(page, name);
      const spill = await page.evaluate(() => {
        const page = document.documentElement.scrollWidth - innerWidth;
        const cells = [...document.querySelectorAll(".insights-gram")].map(
          (c) => c.scrollWidth - c.clientWidth,
        );
        return Math.max(page, ...cells);
      });
      expect(spill, name).toBeLessThanOrEqual(0);
    }
  });
}
