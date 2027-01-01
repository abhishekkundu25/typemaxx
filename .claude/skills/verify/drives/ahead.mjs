export default {
  about: "type with letters hidden, lose a word and get it back, see the level and set it by hand",
  units: ["src/core/ahead", "src/core/metrics", "src/ui/stage", "src/ui/results"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", { storage: { settings: { theme: "quench" } } });
    const app = page.locator("#app");
    const about = page.locator(".app-about");
    const hidden = page.locator('[data-veil="hidden"]');
    const wish = async (name) => {
      await page.keyboard.press("Escape");
      await page.keyboard.type(name);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Escape");
    };
    // By mouse, as someone does who sees it in the menu, and before any key.
    await page.keyboard.press("Escape");
    await page.locator('[data-row="mode"]').getByText("ahead", { exact: true }).click();
    await expect(page.locator('[data-veil="shown"]')).toHaveCount(3);
    await expect(about).toContainText("3 letters hidden, auto");
    await page.waitForTimeout(400);
    await shot(page, "chosen");
    await page.keyboard.press("Escape");
    await wish("hidden 6");
    await expect(about).toContainText("6 letters hidden");

    const text = await words(page);
    await page.keyboard.type(text.slice(0, 24), { delay: 60 });
    await page.waitForTimeout(200);
    await shot(page, "hidden");
    await expect(hidden.first()).toBeAttached();
    // Too long a wait, and the word is back.
    await expect(hidden).toHaveCount(0, { timeout: 2500 });
    await shot(page, "given-back");
    await page.keyboard.type(text.slice(24), { delay: 15 });
    await expect(app).toHaveAttribute("data-screen", "results");
    await expect(page.locator(".results-standing")).toContainText(
      "6 letters hidden, and you kept up.",
    );
    await expect(page.locator(".results-follows")).toContainText(/^1 of \d+ words came back/);
    await expect(page.locator(".results-stats")).toContainText("starting a word");
    await page.waitForTimeout(450);
    await shot(page, "results");
    const kept = await page.evaluate(() => [
      JSON.parse(localStorage.getItem("fettle:history"))[0].ahead.hidden,
      localStorage.getItem("fettle:model"),
    ]);
    expect(kept).toEqual([6, null]);

    await wish("auto");
    await expect(about).toContainText("7 letters hidden, auto");

    // The same in another mode, and off again.
    await page.locator(".app-mode", { hasText: "time" }).click();
    await expect(page.locator("[data-veil]")).toHaveCount(0);
    await wish("hidden 3");
    await expect(about).toContainText("time 30 english 3 letters hidden");
    await page.keyboard.type((await words(page)).slice(0, 14), { delay: 60 });
    await expect(hidden).toHaveCount(3);
    await shot(page, "in-time");
    await page.keyboard.press("Tab");
    await about.getByRole("button", { name: "show them" }).click();
    await expect(page.locator("[data-veil]")).toHaveCount(0);
  },
};
