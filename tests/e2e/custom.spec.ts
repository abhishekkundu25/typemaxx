import { expect, type Page, test } from "@playwright/test";

const calls = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { calls: string[] }).calls);

async function open(page: Page, query = ""): Promise<void> {
  await page.goto(`/harness/custom.html?${query}`);
  await expect(field(page)).toBeFocused();
}
async function paste(page: Page, text: string): Promise<void> {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await page.keyboard.press("ControlOrMeta+V");
}

const field = (page: Page) => page.getByRole("textbox", { name: "Your text" });
const button = (page: Page, name: string) => page.getByRole("button", { name });
const next = (page: Page) => page.locator(".custom-next");
const loss = (page: Page) => page.locator(".custom-loss");

const CODE = 'function greet(name) {\n\treturn "hi " + name;\n}\n';

test("empty, it says what to paste and that it stays here", async ({ page }) => {
  await open(page);
  await expect(field(page)).toHaveAttribute("placeholder", /^Paste it here\./);
  await expect(page.locator(".custom")).toContainText("They stay in this browser.");
  await expect(button(page, "type this")).toBeDisabled();
  await expect(button(page, "clear")).toBeHidden();
  await page.keyboard.press("ControlOrMeta+Enter");
  expect(await calls(page)).toEqual([]);
});

test("a paste is counted at once, with what it lost and how it will read", async ({ page }) => {
  await open(page);
  await paste(page, "\u201cHello\u201d \u{1F44B}\n\nworld\u2026 \u2192 ".repeat(30));
  await expect(page.locator(".custom-size")).toContainText("passages of about 25 words");
  await expect(page.locator(".custom-words")).toHaveText("60 words");
  await expect(loss(page)).toHaveText("Left out: 30 emoji and 30 characters no keyboard has.");
  await expect(next(page)).toContainText('starts with"Hello" world... "Hello" world...');
  await expect(page.getByRole("status")).toContainText("60 words, ");
  await page.keyboard.type("more");
  await expect(page.locator(".custom-words")).toHaveText("61 words");
});

test("a text over the limit says where it was cut", async ({ page }) => {
  await open(page);
  await paste(page, "word ".repeat(30_000));
  await expect(loss(page)).toHaveText("Cut at 50,000 characters.");
  await expect(page.locator(".custom-words")).toHaveText("10,000 words");
});

test("the same text keeps its place, another one starts at the beginning", async ({ page }) => {
  await open(page, "case=half");
  await expect(next(page)).toContainText("next, 13 of 36");
  await page.keyboard.press("ControlOrMeta+Enter");
  expect(await calls(page)).toEqual(["use from 300"]);

  await open(page, "case=half");
  await page.keyboard.type("x");
  await expect(next(page)).toContainText("starts with");
  await page.keyboard.press("Backspace");
  await expect(next(page)).toContainText("next, 13 of 36");
  await page.keyboard.type("x");
  await button(page, "type this").click();
  expect(await calls(page)).toEqual(["use from 0"]);
});

test("keys in the field only write, and Escape leaves it for the button", async ({ page }) => {
  await open(page);
  await page.keyboard.type("no 10");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveValue("no 1\n");
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(button(page, "type this")).toBeFocused();
  await expect(field(page)).toHaveValue("no 1\n");
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("Escape");
  expect(await calls(page)).toEqual(["back"]);
});

test("an empty field is left with the page, and one with nothing to type still lets go", async ({
  page,
}) => {
  await open(page);
  await field(page).fill("\u{1F44B}");
  await expect(button(page, "type this")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(button(page, "clear")).toBeFocused();
  await page.keyboard.press("0");
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("");
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("Escape");
  expect(await calls(page)).toEqual(["back"]);
});

test("Escape that ends an input method's word stays with it", async ({ page }) => {
  await open(page, "case=prose");
  const press = (init: object) =>
    field(page).evaluate(
      (el, more) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
            ...more,
          }),
        ),
      init,
    );
  for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
    // True when nobody took it from the browser.
    expect(await press(composing)).toBe(true);
    await expect(field(page)).toBeFocused();
  }
  expect(await press({})).toBe(false);
  await expect(field(page)).not.toBeFocused();
});

test("with vim keys q goes back from a button and is a letter in the field", async ({ page }) => {
  await open(page, "vim");
  const back = button(page, "back");
  await page.keyboard.type("q");
  await expect(field(page)).toHaveValue("q");
  await expect(back).toHaveText("backesc", { useInnerText: true });
  await page.keyboard.press("Escape");
  await expect(back).toHaveText("backq", { useInnerText: true });
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("q");
  expect(await calls(page)).toEqual(["back"]);
});

test("a key finds the field again when nothing has the focus", async ({ page }) => {
  await open(page, "case=prose");
  await field(page).blur();
  await page.keyboard.press("Backspace");
  await expect(field(page)).toBeFocused();
  expect(await calls(page)).toEqual([]);
});

test("on a button 0 clears, undo restores and Backspace does nothing", async ({ page }) => {
  await open(page, "case=prose");
  const text = await field(page).inputValue();
  await expect(button(page, "clear").locator("kbd")).toBeHidden();
  // With the focus nowhere a key is meant for the text, so it is not offered there either.
  await field(page).blur();
  await expect(button(page, "clear").locator("kbd")).toBeHidden();
  await button(page, "clear").focus();
  await expect(button(page, "clear").locator("kbd")).toBeVisible();
  await page.keyboard.press("0");
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(field(page)).toHaveValue(text);
  await button(page, "back").focus();
  await page.keyboard.press("Backspace");
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual(["back"]);
});

test("a text that was in use can be taken away", async ({ page }) => {
  await open(page, "case=prose");
  await button(page, "clear").click();
  await expect(button(page, "remove my text")).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+Enter");
  expect(await calls(page)).toEqual(["remove"]);
});

test("code is typed to its end and the page knows the next part", async ({ page }) => {
  await open(page, "count=10");
  await paste(page, CODE.repeat(3));
  await page.keyboard.press("ControlOrMeta+Enter");
  const words = (await page.locator("#stage-text").textContent()) ?? "";
  expect(words).toMatch(/^function greet\(name\) \{ return "hi " \+ name; \}/);
  await page.keyboard.type(words);
  await expect(next(page)).toContainText("next, 2 of 3");
});

for (const width of [360, 768, 1440]) {
  test(`nothing spills and the button is in reach at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const query of ["", "case=half", "case=word"]) {
      await open(page, query);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        query,
      ).toBeLessThanOrEqual(0);
      await expect(button(page, "type this")).toBeInViewport({ ratio: 1 });
    }
  });
}
