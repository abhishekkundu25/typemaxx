import { expect, type Page, test } from "@playwright/test";
import { slowAtTh } from "./typists.ts";

/** Pages with a way back, and pages that open the menu on Escape. */
const SIDE = ["weak spots", "statistics", "your text"] as const;
const MODEL = slowAtTh();
const modified = ["Shift+Escape", "Control+Escape", "Alt+Escape", "Meta+Escape"];

const app = (page: Page) => page.locator("#app");
const menu = (page: Page) => page.locator("dialog.menu");
const field = (page: Page) => page.getByRole("textbox", { name: "Your text" });
const picks = (page: Page) => page.locator(".insights-picks");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
/** Where the page is now, without waiting for it to become something else. */
const now = async (page: Page) => ({
  screen: await app(page).getAttribute("data-screen"),
  menu: await menu(page).isVisible(),
});
const words = async (page: Page) => (await page.locator("#stage-text").textContent()) ?? "";
const kept = (page: Page) => page.evaluate(() => JSON.stringify({ ...localStorage }));

async function visit(page: Page, vim = false): Promise<void> {
  await page.addInitScript(
    ([settings, model]) => {
      if (localStorage.getItem("fettle:settings")) return;
      localStorage.setItem("fettle:settings", settings);
      localStorage.setItem("fettle:model", model);
    },
    [JSON.stringify({ mode: "words", count: 10, vim }), JSON.stringify(MODEL)] as const,
  );
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
}
/** From the menu, which its button opens on every page. */
async function wish(page: Page, name: string): Promise<void> {
  await button(page, "menu").click();
  await page.locator(".menu-row", { hasText: name }).last().click();
}
async function go(page: Page, name: (typeof SIDE)[number]): Promise<void> {
  if (name === "your text") await wish(page, name);
  else await page.locator(".app-head").getByRole("button", { name, exact: true }).click();
  await expect(app(page)).toHaveAttribute("data-screen", name);
}
async function finish(page: Page): Promise<void> {
  await page.keyboard.type(await words(page), { delay: 5 });
  await expect(app(page)).toHaveAttribute("data-screen", "results");
  // The results ignore the tail of the run.
  await page.waitForTimeout(450);
}

for (const vim of [false, true]) {
  const how = vim ? "with vim keys" : "without vim keys";

  for (const name of SIDE) {
    test(`Escape goes from ${name} to the words, and only there opens the menu, ${how}`, async ({
      page,
    }) => {
      await visit(page, vim);
      await go(page, name);
      await page.keyboard.press("Escape");
      expect(await now(page)).toEqual({ screen: "test", menu: false });
      await page.keyboard.press("Escape");
      expect(await now(page)).toEqual({ screen: "test", menu: true });
      await page.keyboard.press("Escape");
      expect(await now(page)).toEqual({ screen: "test", menu: false });
      await page.keyboard.type((await words(page)).charAt(0));
      await expect(page.locator(".stage-ok")).toHaveCount(1);
    });

    test(`a held Escape goes back from ${name} and no further, ${how}`, async ({ page }) => {
      await visit(page, vim);
      await go(page, name);
      for (let i = 0; i < 4; i++) await page.keyboard.down("Escape");
      expect(await now(page)).toEqual({ screen: "test", menu: false });
      await page.keyboard.up("Escape");
      await page.keyboard.press("Escape");
      expect(await now(page)).toEqual({ screen: "test", menu: true });
    });

    test(`Backspace and Escape with a modifier stay on ${name}, ${how}`, async ({ page }) => {
      await visit(page, vim);
      await go(page, name);
      if (name === "your text") await button(page, "back").focus();
      for (const key of ["Backspace", ...modified]) {
        await page.keyboard.press(key);
        expect(await now(page), key).toEqual({ screen: name, menu: false });
      }
      // WebKit would go back in the history, and leave the site.
      const left = await page.evaluate(() =>
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true }),
        ),
      );
      expect(left).toBe(false);
    });
  }

  test(`Escape opens the menu over the words and the results, ${how}`, async ({ page }) => {
    await visit(page, vim);
    for (const key of modified) {
      await page.keyboard.press(key);
      expect(await now(page), key).toEqual({ screen: "test", menu: false });
    }
    const text = await words(page);
    await page.keyboard.type(text.slice(0, 4));
    await page.keyboard.press("Escape");
    expect(await now(page)).toEqual({ screen: "test", menu: true });
    await page.keyboard.press("Escape");
    // The run waits where it was. Shift+Enter begins it again.
    await expect(page.locator(".stage-ok")).not.toHaveCount(0);
    expect(await words(page)).toBe(text);
    await page.keyboard.press("Shift+Enter");
    await expect(page.locator(".stage-ok")).toHaveCount(0);

    await finish(page);
    const shown = await page.locator(".results").elementHandle();
    for (const key of modified) {
      await page.keyboard.press(key);
      expect(await now(page), key).toEqual({ screen: "results", menu: false });
    }
    const repeat = button(page, "repeat");
    await repeat.focus();
    await page.keyboard.press("Escape");
    expect(await now(page)).toEqual({ screen: "results", menu: true });
    await page.keyboard.press("Escape");
    expect(await now(page)).toEqual({ screen: "results", menu: false });
    await expect(repeat).toBeFocused();
    expect(await shown?.evaluate((el) => el.isConnected)).toBe(true);
  });

  test(`the hints name the way back, ${how}`, async ({ page }) => {
    await visit(page, vim);
    const said = (name: string) => button(page, name).innerText();
    expect((await said("menu")).replace(/\s/g, "")).toBe("menuesc");
    for (const name of SIDE) {
      await go(page, name);
      expect(await said("menu")).toBe("menu");
      // In the field q is a letter.
      const out = vim && name !== "your text" ? "q" : "esc";
      expect((await said("back")).replace(/\s/g, "")).toBe(`back${out}`);
    }
    await page.keyboard.press("Escape");
    await finish(page);
    expect((await said("menu")).replace(/\s/g, "")).toBe("menuesc");
  });
}

for (const name of SIDE) {
  test(`with vim keys q goes back from ${name}, and a held one types nothing`, async ({ page }) => {
    await visit(page, true);
    await go(page, name);
    if (name === "your text") await button(page, "back").focus();
    for (let i = 0; i < 4; i++) await page.keyboard.down("q");
    expect(await now(page)).toEqual({ screen: "test", menu: false });
    await page.keyboard.up("q");
    await expect(page.locator(".stage-ok, .stage-bad")).toHaveCount(0);
    // It is a letter like any other again.
    await page.keyboard.press("q");
    await expect(page.locator(".stage-ok, .stage-bad")).toHaveCount(1);
  });
}

test("q does nothing on the results, and nowhere without vim keys", async ({ page }) => {
  await visit(page, true);
  await finish(page);
  await page.keyboard.press("q");
  expect(await now(page)).toEqual({ screen: "results", menu: false });
  await wish(page, "vim keys");
  await button(page, "close").click();
  for (const name of ["weak spots", "statistics"] as const) {
    await go(page, name);
    await page.keyboard.press("q");
    expect(await now(page)).toEqual({ screen: name, menu: false });
  }
});

test("Escape in the middle of a search stays on the weak spots, held or not", async ({ page }) => {
  await visit(page, true);
  await go(page, "weak spots");
  const gram = page.locator(".insights-gram-hero");
  await page.keyboard.press("j");
  const start = (await gram.textContent()) ?? "";
  await page.keyboard.type("/an");
  await expect(gram).toHaveText("an");
  expect(start).not.toBe("an");
  for (let i = 0; i < 3; i++) await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  expect(await now(page)).toEqual({ screen: "weak spots", menu: false });
  await expect(gram).toHaveText(start);
});

test("a held Escape whose first press was not ours does nothing", async ({ page }) => {
  await visit(page);
  const press = (init: object) =>
    page.evaluate(
      (more) =>
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
            ...more,
          }),
        ),
      init,
    );
  for (const foreign of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }]) {
    await press(foreign);
    expect(await now(page)).toEqual({ screen: "test", menu: false });
  }
  await go(page, "statistics");
  await press({ repeat: true });
  expect(await now(page)).toEqual({ screen: "statistics", menu: false });
  await press({});
  expect(await now(page)).toEqual({ screen: "test", menu: false });
  await press({});
  expect(await now(page)).toEqual({ screen: "test", menu: true });
});

test("the menu gives the focus back where its button was clicked from", async ({ page }) => {
  await visit(page);
  await go(page, "weak spots");
  await page.keyboard.type("an");
  const an = page.locator('[role="option"][aria-label^="an, "]');
  await expect(an).toBeFocused();
  await button(page, "menu").click();
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(an).toBeFocused();
  await go(page, "your text");
  await page.keyboard.type("one ");
  await button(page, "menu").click();
  await button(page, "close").click();
  await page.keyboard.type("two");
  await expect(field(page)).toHaveValue("one two");
});

const PASTE = "Half a letter that nobody has used yet.";

const WAYS: Readonly<Record<string, (page: Page) => Promise<void>>> = {
  "Escape twice": async (page) => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  },
  "a click on another mode": (page) => button(page, "quote").click(),
  "a click on the statistics": (page) => button(page, "statistics").click(),
  "another mode from the menu": async (page) => {
    await button(page, "menu").click();
    await page.locator('[data-row="mode"]').getByText("quote", { exact: true }).click();
    await button(page, "close").click();
  },
};
for (const [way, leave] of Object.entries(WAYS)) {
  test(`a pasted text is still there after ${way}, and only in memory`, async ({ page }) => {
    await visit(page);
    await go(page, "your text");
    await field(page).fill(PASTE);
    await leave(page);
    await expect(app(page)).not.toHaveAttribute("data-screen", "your text");
    expect(await kept(page)).not.toContain("Half a letter");
    await go(page, "your text");
    await expect(field(page)).toHaveValue(PASTE);
    await page.reload();
    await go(page, "your text");
    await expect(field(page)).toHaveValue("");
  });
}

test("a text that was cleared, used up or taken away does not come back", async ({ page }) => {
  await visit(page);
  const back = () => button(page, "back").click();
  await go(page, "your text");
  await field(page).fill(PASTE);
  await back();
  await go(page, "your text");
  await expect(field(page)).toHaveValue(PASTE);
  await button(page, "clear").click();
  await back();
  await go(page, "your text");
  await expect(field(page)).toHaveValue("");

  // Used: it is the text now, as it is typed, and an edit that was given up by hand leaves it so.
  await field(page).fill(`${PASTE} \u{1F44B}`);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(app(page)).toHaveAttribute("data-screen", "test");
  await go(page, "your text");
  await expect(field(page)).toHaveValue(PASTE);
  await field(page).fill(`${PASTE} More.`);
  await back();
  await go(page, "your text");
  await expect(field(page)).toHaveValue(`${PASTE} More.`);
  await field(page).fill(PASTE);
  await back();
  await go(page, "your text");
  await expect(field(page)).toHaveValue(PASTE);

  // Taken away, with an edit of it before that.
  await field(page).fill(`${PASTE} More.`);
  await button(page, "clear").click();
  await button(page, "remove my text").click();
  await go(page, "your text");
  await expect(field(page)).toHaveValue("");
});

test("erasing takes the unused text and the picks with it, from this tab and another", async ({
  page,
  context,
}) => {
  await visit(page);
  const erase = async (at: Page) => {
    await wish(at, "erase everything");
    await at.locator('[data-row="erase"]').click();
    await expect(at.locator(".app-notice")).toContainText("erased");
  };
  await go(page, "weak spots");
  await page.keyboard.press("5");
  await go(page, "your text");
  await field(page).fill(PASTE);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await erase(page);
  await go(page, "your text");
  await expect(field(page)).toHaveValue("");

  await field(page).fill(PASTE);
  await page.keyboard.press("ControlOrMeta+Enter");
  await go(page, "your text");
  await field(page).fill(`${PASTE} More.`);
  await button(page, "back").click();
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.locator(".stage-line").first()).toBeVisible();
  await erase(other);
  // This tab has heard of it once it types something else.
  await expect(page.locator(".app-about")).not.toContainText("passage");
  await go(page, "your text");
  await expect(field(page)).toHaveValue("");

  // The same combinations, learned again, are not picked.
  await other.evaluate((m) => localStorage.setItem("fettle:model", m), JSON.stringify(MODEL));
  await go(page, "weak spots");
  await expect(page.locator('[role="option"]').first()).toBeVisible();
  await expect(picks(page)).toHaveClass(/insights-picks-none/);
});

test("picks are still picked after Escape, until they are cleared or drilled", async ({ page }) => {
  await visit(page);
  await go(page, "weak spots");
  const on = page.locator('[role="option"][aria-selected="true"]');
  await page.locator('[role="option"][aria-label^="a, "]').click();
  await page.locator('[role="option"][aria-label^="th, "]').click();
  await page.keyboard.press("Escape");
  expect(await now(page)).toEqual({ screen: "test", menu: false });
  await go(page, "weak spots");
  await expect(picks(page)).toHaveText("a th");
  await expect(on).toHaveCount(2);
  expect(await kept(page)).not.toContain("picked");

  await page.keyboard.press("0");
  await page.keyboard.press("Escape");
  await go(page, "weak spots");
  await expect(picks(page)).toHaveClass(/insights-picks-none/);
  await expect(on).toHaveCount(0);

  await page.locator('[role="option"][aria-label^="a, "]').click();
  await page.keyboard.press("Escape");
  await go(page, "weak spots");
  await page.keyboard.press("Enter");
  await expect(page.locator(".app-about")).toContainText("drill");
  expect((await words(page)).split(" ")[0]).toBe("a");
  await go(page, "weak spots");
  await expect(picks(page)).toHaveClass(/insights-picks-none/);
});

test("a pick that is not listed any more is forgotten for good", async ({ page, context }) => {
  await visit(page);
  await go(page, "weak spots");
  await page.locator('[role="option"][aria-label^="a, "]').click();
  await page.locator('[role="option"][aria-label^="th, "]').click();
  await page.keyboard.press("Escape");
  const other = await context.newPage();
  await other.goto("/icon.svg");
  const learn = (model: unknown) =>
    other.evaluate((m) => localStorage.setItem("fettle:model", m), JSON.stringify(model));
  const { a: _, ...rest } = MODEL.grams as Record<string, unknown>;
  for (const model of [{ ...MODEL, grams: rest }, MODEL]) {
    await learn(model);
    await go(page, "weak spots");
    await expect(picks(page)).toHaveText("th");
    await page.keyboard.press("Escape");
  }
});
