export default {
  about: "change words, punctuation and theme from the Escape menu, and find them after a reload",
  units: ["src/saved", "src/ui/menu", "src/settings", "src/ui/theme"],
  async drive({ open, shot, expect }) {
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
  },
};
