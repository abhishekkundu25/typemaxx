export default {
  about:
    "change words, punctuation and theme from the Escape menu, find them after a reload, and rest in it during a run",
  units: ["src/saved", "src/ui/menu", "src/settings", "src/ui/theme"],
  async drive({ open, words, shot, expect }) {
    const page = await open();
    const menu = page.getByRole("dialog", { name: "menu" });
    const about = page.locator(".app-about");
    await expect(page.locator(".stage-line").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeVisible();
    for (const wish of ["1k", "punct", "nord"]) {
      await page.keyboard.type(wish);
      await page.keyboard.press("Enter");
    }
    await expect(about).toContainText("english 1k");
    await shot(page, "menu");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await page.reload();
    await expect(about).toContainText("english 1k");
    await expect(about).toContainText("punctuation");
    await expect(page.locator("html")).toHaveCSS("background-color", "rgb(46, 52, 64)");
    await shot(page, "after-reload");

    // The menu in the middle of a run: a rest, and a theme costs nothing.
    const right = page.locator(".stage-ok");
    const left = page.locator(".stage-count");
    const text = await words(page);
    const typed = text.slice(0, 12).replaceAll(" ", "").length;
    await page.keyboard.type(text.slice(0, 12), { delay: 30 });
    await page.keyboard.press("Escape");
    await expect(menu).toBeVisible();
    const before = await left.textContent();
    await page.keyboard.type("moss");
    await page.keyboard.press("Enter");
    // Longer than the second in which the number would change.
    await page.waitForTimeout(1500);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(right).toHaveCount(typed);
    expect(await left.textContent()).toBe(before);
    await shot(page, "after-a-rest");
    // The clock goes on from there, and does not jump over the rest.
    await page.keyboard.type(text.slice(12, 13));
    await page.waitForTimeout(300);
    expect(Number(before) - Number(await left.textContent())).toBeLessThanOrEqual(1);
    await expect(left).not.toHaveText(before);
    await page.keyboard.type(text.slice(13, 20), { delay: 30 });
    await expect(right).toHaveCount(text.slice(0, 20).replaceAll(" ", "").length);
  },
};
