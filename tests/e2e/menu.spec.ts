import { expect, type Page, test } from "@playwright/test";
import type { Settings } from "../../src/settings/schema.ts";

const NORD = "#2e3440";
const QUENCH = "#0f2b2f";

const settings = (page: Page): Promise<Settings> =>
  page.evaluate(() => window.menuHarness.settings.get());
const log = (page: Page): Promise<string[]> => page.evaluate(() => window.menuHarness.log);
/** The theme on the page, which can be ahead of the one in the settings. */
const pageTheme = (page: Page): Promise<string> =>
  page.evaluate(() => document.documentElement.style.getPropertyValue("--bg"));
const selected = (page: Page) => page.locator('[role="option"][aria-selected="true"]');
const menu = (page: Page) => page.getByRole("dialog", { name: "menu" });
const filter = (page: Page) => page.getByRole("combobox", { name: "find a setting" });

async function visit(page: Page, stored: Partial<Settings> = {}): Promise<void> {
  await page.addInitScript(
    (value) => localStorage.setItem("harness-menu", JSON.stringify(value)),
    stored,
  );
  await page.goto("/harness/menu.html");
  await page.waitForFunction(() => window.menuHarness !== undefined);
}

async function openMenu(page: Page, stored: Partial<Settings> = {}): Promise<void> {
  await visit(page, stored);
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeVisible();
}

test("Escape opens and closes, and focus goes back where it was", async ({ page }) => {
  await openMenu(page);
  await expect(filter(page)).toBeFocused();
  await expect(selected(page)).toHaveAccessibleName("theme, quench");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(page.getByLabel("type here")).toBeFocused();
  // One key reached the page: the Escape that opened the menu.
  expect(await log(page)).toEqual(["page:Escape", "open", "close"]);
});

test("holding Escape opens or closes once", async ({ page }) => {
  await visit(page);
  await page.keyboard.down("Escape");
  await page.keyboard.down("Escape");
  await expect(menu(page)).toBeVisible();
  await page.keyboard.up("Escape");
  await page.keyboard.down("Escape");
  await page.keyboard.down("Escape");
  await expect(menu(page)).toBeHidden();
  await page.keyboard.up("Escape");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeVisible();
});

test("up, down and Tab move the selection, and it comes round", async ({ page }) => {
  await openMenu(page);
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toHaveAccessibleName("mode, time");
  await page.keyboard.press("Tab");
  await expect(selected(page)).toHaveAccessibleName("time, 30");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(selected(page)).toHaveAccessibleName("erase everything");
  await expect(filter(page)).toBeFocused();
  await expect(filter(page)).toHaveAttribute("aria-activedescendant", "menu-row-erase");
});

test("down visits every row once, in the order they are read", async ({ page }) => {
  await openMenu(page);
  const seen: string[] = [];
  const rows = await page.locator('[role="option"]:visible').count();
  for (let i = 0; i < rows; i++) {
    seen.push((await selected(page).getAttribute("data-row")) ?? "");
    await page.keyboard.press("ArrowDown");
  }
  expect(seen).toEqual(
    (
      "theme mode seconds words punctuation numbers hide font size caret glide live keyboard sound vim " +
      "practise weak restart export import erase"
    ).split(" "),
  );
  await expect(selected(page)).toHaveAccessibleName("theme, quench");
});

test("left and right change the value at once", async ({ page }) => {
  await openMenu(page);
  await page.keyboard.press("ArrowRight");
  expect((await settings(page)).theme).toBe("blueprint");
  expect(await pageTheme(page)).toBe("#12376b");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  expect((await settings(page)).theme).toBe("github light");
  expect(await page.evaluate(() => document.documentElement.style.colorScheme)).toBe("light");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#ffffff");
  await expect(selected(page)).toHaveAccessibleName("theme, github light");
  await expect(page.getByRole("status")).toHaveText("theme github light");
});

test("changing the mode swaps the rows that belong to it", async ({ page }) => {
  await openMenu(page);
  const row = (id: string) => page.locator(`[data-row="${id}"]`);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".page-summary")).toHaveText("words 25, english");
  await expect(row("count")).toBeVisible();
  await expect(row("seconds")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(row("quoteLength")).toBeVisible();
  await expect(row("words")).toBeHidden();
  await expect(row("punctuation")).toBeHidden();
});

test("a filter puts Enter on the option and shows a theme before it is chosen", async ({
  page,
}) => {
  await openMenu(page);
  await page.keyboard.type("nord");
  await expect(page.locator(".menu-hint")).toContainText("enter theme: nord");
  await expect(page.getByRole("status")).toHaveText("theme nord, Enter to choose");
  expect(await pageTheme(page)).toBe(NORD);
  expect((await settings(page)).theme).toBe("quench");

  await page.keyboard.press("Escape");
  await expect(filter(page)).toHaveValue("");
  await expect(menu(page)).toBeVisible();
  expect(await pageTheme(page)).toBe(QUENCH);

  await page.keyboard.type("nord");
  await page.keyboard.press("Enter");
  expect((await settings(page)).theme).toBe("nord");
  await expect(filter(page)).toHaveValue("");
  await expect(selected(page)).toHaveAccessibleName("theme, nord");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  expect(await pageTheme(page)).toBe(NORD);
});

for (const [query, key, value] of [
  ["1k", "words", "english 1k"],
  ["60", "seconds", 60],
  ["thock", "sound", "thock"],
  ["punct", "punctuation", true],
] as const) {
  test(`"${query}" and Enter sets ${key}`, async ({ page }) => {
    await openMenu(page);
    await page.keyboard.type(query);
    await page.keyboard.press("Enter");
    expect((await settings(page))[key]).toBe(value);
  });
}

test("inside a filter the arrows stay on what matches", async ({ page }) => {
  await openMenu(page);
  await page.keyboard.type("light");
  await page.keyboard.press("ArrowRight");
  expect((await settings(page)).theme).toBe("github light");
  await page.keyboard.press("ArrowRight");
  expect((await settings(page)).theme).toBe("solarized light");
  await page.keyboard.press("Escape");
  await page.keyboard.type("data");
  await expect(selected(page)).toHaveAccessibleName("export data");
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toHaveAccessibleName("import data");
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toHaveAccessibleName("export data");
});

test("Backspace edits the filter, and no match says so and does nothing", async ({ page }) => {
  await openMenu(page);
  await page.keyboard.type("nordx");
  await expect(page.locator(".menu-hint")).toContainText("nothing matches “nordx”");
  await expect(selected(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  expect((await settings(page)).theme).toBe("quench");
  await page.keyboard.press("Backspace");
  await expect(selected(page)).toHaveAccessibleName("theme, quench");
  await expect(page.locator(".menu-hint")).toContainText("theme: nord");
});

test("a setting of another mode is named, not lost", async ({ page }) => {
  await openMenu(page, { mode: "quote" });
  await page.keyboard.type("60");
  await expect(page.locator(".menu-hint")).toContainText("“60” needs time mode");
});

test("an action closes the menu and runs", async ({ page }) => {
  await openMenu(page);
  await page.keyboard.type("ngram");
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeHidden();
  expect((await log(page)).slice(-2)).toEqual(["close", "weak"]);
});

test("erase asks in place; Escape and moving away both keep the data", async ({ page }) => {
  await openMenu(page);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(selected(page)).toHaveText("Erase every run, weak spot and setting?");
  await page.keyboard.press("Escape");
  await expect(selected(page)).toHaveText("erase everything");
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await expect(selected(page)).toHaveText("erase everything");
  expect(await log(page)).not.toContain("erase");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeHidden();
  expect(await log(page)).toContain("erase");
});

test("a double click does not answer the question it asked", async ({ page }) => {
  await openMenu(page);
  const erase = page.locator('[data-row="erase"]');
  await erase.dblclick();
  await expect(erase).toHaveText("Erase every run, weak spot and setting?");
  expect(await log(page)).not.toContain("erase");
  await erase.click();
  expect(await log(page)).toContain("erase");
});

test("the mouse previews a theme, chooses values and closes from the page", async ({ page }) => {
  await openMenu(page);
  await page.locator('[data-theme="nord"]').hover();
  expect(await pageTheme(page)).toBe(NORD);
  expect((await settings(page)).theme).toBe("quench");
  await page.locator('[data-row="caret"] .menu-label').hover();
  expect(await pageTheme(page)).toBe(QUENCH);
  await expect(selected(page)).toHaveAccessibleName("caret, line");

  await page.locator('[data-theme="nord"]').click();
  await page.getByText("block", { exact: true }).click();
  await page.locator('[data-row="numbers"] .menu-label').click();
  expect(await settings(page)).toMatchObject({ theme: "nord", caret: "block", numbers: true });
  await expect(filter(page)).toBeFocused();

  await page.mouse.click(400, 40);
  await expect(menu(page)).toBeHidden();
  expect(await pageTheme(page)).toBe(NORD);
});

test("a chosen font loads, then replaces the old one", async ({ page }) => {
  const fonts: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".woff2")) fonts.push(request.url());
  });
  await openMenu(page);
  await page.evaluate(() => document.fonts.ready);
  expect(fonts.filter((url) => !url.includes("spline-sans"))).toEqual([]);
  await page.keyboard.type("jetbrains");
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--font-type")))
    .toContain("JetBrains Mono Variable");
  expect(fonts.some((url) => url.includes("jetbrains-mono-latin-wght"))).toBe(true);
  expect(await page.evaluate(() => document.fonts.check('16px "JetBrains Mono Variable"'))).toBe(
    true,
  );
});

test("text size changes the page", async ({ page }) => {
  await openMenu(page);
  const size = () =>
    page.locator(".page-words").evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  const before = await size();
  await page.keyboard.type("huge");
  await page.keyboard.press("Enter");
  expect(await size()).toBeGreaterThan(before * 1.5);
});

test("keys work before the opening animation ends", async ({ page }) => {
  await visit(page);
  const theme = await page.evaluate(() => {
    const { menu: m, settings: s } = window.menuHarness;
    const key = (name: string) =>
      window.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
    m.open();
    key("ArrowRight");
    return s.get().theme;
  });
  expect(theme).toBe("blueprint");
});

for (const [width, height] of [
  [360, 740],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1440, 900],
] as const) {
  test(`fits at ${width} by ${height} with the page in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openMenu(page);
    const box = await page.evaluate(() => {
      const sheet = document.querySelector(".menu");
      const list = document.querySelector(".menu-list");
      if (!sheet || !list) throw new Error("no menu");
      return {
        page: document.documentElement.scrollWidth,
        sideways: list.scrollWidth - list.clientWidth,
        down: list.scrollHeight - list.clientHeight,
        top: sheet.getBoundingClientRect().top,
      };
    });
    expect(box.page).toBe(width);
    expect(box.sideways).toBe(0);
    if (width > 1000) expect(box.down).toBe(0);
    expect(box.top / height).toBeGreaterThan(0.4);
    // The last row can be reached, and is in view when it is.
    await page.keyboard.press("ArrowUp");
    await expect(selected(page)).toHaveAccessibleName("erase everything");
    await expect(selected(page)).toBeInViewport({ ratio: 1 });
  });
}

test("reduced motion leaves nothing moving", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openMenu(page);
  const seconds = await menu(page).evaluate((el) => getComputedStyle(el).animationDuration);
  expect(Number.parseFloat(seconds)).toBeLessThan(0.001);
});

const hint = (page: Page) => page.locator(".menu-hint");

test("with vim keys the menu opens ready to move, and letters stay out of the field", async ({
  page,
}) => {
  await openMenu(page, { vim: true });
  await expect(filter(page)).toHaveAttribute("placeholder", /^\/ finds/);
  await expect(hint(page)).toHaveText("j k moveh l changeq close");
  await page.keyboard.press("j");
  await expect(selected(page)).toHaveAccessibleName("mode, time");
  await page.keyboard.press("l");
  expect((await settings(page)).mode).toBe("words");
  await page.keyboard.press("h");
  expect((await settings(page)).mode).toBe("time");
  await page.keyboard.press("k");
  await expect(selected(page)).toHaveAccessibleName("theme, quench");
  await page.keyboard.press("G");
  await expect(selected(page)).toHaveAccessibleName("erase everything");
  await page.keyboard.type("gg");
  await expect(selected(page)).toHaveAccessibleName("theme, quench");

  await page.keyboard.type("xnord1 ?H");
  await expect(filter(page)).toHaveValue("");
  await expect(selected(page)).toHaveAccessibleName("theme, quench");
  await expect(menu(page)).toBeVisible();

  // What moved before still moves.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await expect(selected(page)).toHaveAccessibleName("time, 30");
  await page.keyboard.press("ArrowRight");
  expect((await settings(page)).seconds).toBe(60);
  await page.keyboard.press("Enter");
  expect((await settings(page)).seconds).toBe(120);
});

test("with vim keys / starts the filter, and Enter and Escape both end it", async ({ page }) => {
  await openMenu(page, { vim: true });
  await page.keyboard.down("/");
  await page.keyboard.down("/");
  await page.keyboard.up("/");
  await expect(filter(page)).toHaveValue("");
  await expect(filter(page)).toHaveAttribute("placeholder", /^find/);
  await expect(hint(page)).toHaveText("↑↓ move←→ changeesc back");
  // Letters that would move, change, go to the end and close.
  await page.keyboard.type("jkhlGgq/");
  await expect(filter(page)).toHaveValue("jkhlGgq/");
  await page.keyboard.press("Escape");
  await expect(filter(page)).toHaveValue("");
  await expect(menu(page)).toBeVisible();
  await page.keyboard.type("ggj");
  await expect(selected(page)).toHaveAccessibleName("mode, time");
  await expect(filter(page)).toHaveValue("");

  await page.keyboard.type("/nord");
  await expect(hint(page)).toHaveText("enter theme: nordesc back");
  await page.keyboard.press("Enter");
  expect((await settings(page)).theme).toBe("nord");
  await page.keyboard.press("l");
  expect((await settings(page)).theme).toBe("dracula");

  // Nothing looked for, nothing changed.
  await page.keyboard.press("/");
  await page.keyboard.press("Enter");
  expect((await settings(page)).theme).toBe("dracula");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
});

test("q closes, and neither it nor its repeats reach the page", async ({ page }) => {
  await openMenu(page, { vim: true });
  await page.keyboard.down("q");
  await page.keyboard.down("q");
  await page.keyboard.up("q");
  await expect(menu(page)).toBeHidden();
  await expect(page.getByLabel("type here")).toBeFocused();
  await expect(page.getByLabel("type here")).toHaveValue("");
  expect(await log(page)).toEqual(["page:Escape", "open", "close"]);
});

test("a held j goes on moving, and a j with ctrl does not move", async ({ page }) => {
  await openMenu(page, { vim: true });
  for (let i = 0; i < 3; i++) await page.keyboard.down("j");
  await page.keyboard.up("j");
  await expect(selected(page)).toHaveAccessibleName("word list, english");
  await page.keyboard.press("Control+j");
  await expect(selected(page)).toHaveAccessibleName("word list, english");
});

test("a click into the field starts the filter", async ({ page }) => {
  await openMenu(page, { vim: true });
  await filter(page).click();
  await page.keyboard.type("jet");
  await expect(selected(page)).toHaveAccessibleName("font, spline sans mono");
});

test("switching vim keys changes the open menu at once, both ways", async ({ page }) => {
  await openMenu(page);
  await expect(hint(page)).toHaveText("↑↓ move←→ changeesc close");
  await page.keyboard.type("vim");
  await page.keyboard.press("Enter");
  expect((await settings(page)).vim).toBe(true);
  await expect(hint(page)).toHaveText("j k moveh l changeq close");
  await page.keyboard.press("k");
  await expect(selected(page)).toHaveAccessibleName("key sound, off");
  await page.keyboard.press("j");
  await page.keyboard.press("l");
  expect((await settings(page)).vim).toBe(false);
  await expect(hint(page)).toHaveText("↑↓ move←→ changeesc close");
  await page.keyboard.type("j");
  await expect(filter(page)).toHaveValue("j");

  // Switched while the filter holds something, the letters stay with the filter.
  await filter(page).fill("vim");
  await page.keyboard.press("ArrowRight");
  await expect(hint(page)).toContainText("esc back");
  await page.keyboard.type(" k");
  await expect(filter(page)).toHaveValue("vim k");
});

test("q answers a question like Escape, and closes only without one", async ({ page }) => {
  await openMenu(page, { vim: true });
  await page.keyboard.press("G");
  await page.keyboard.press("Enter");
  await expect(selected(page)).toHaveText("Erase every run, weak spot and setting?");
  await expect(hint(page)).toHaveText("enter go aheadq cancel");
  await page.keyboard.down("q");
  await page.keyboard.down("q");
  await page.keyboard.up("q");
  await expect(selected(page)).toHaveText("erase everything");
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press("q");
  await expect(menu(page)).toBeHidden();
});

test("Escape with a modifier does nothing in the menu", async ({ page }) => {
  await openMenu(page);
  for (const held of ["Shift", "Control", "Alt", "Meta"]) {
    await page.keyboard.press(`${held}+Escape`);
    expect(await menu(page).isVisible(), held).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
});
