const LETTER = `“Dear Zoë,” it began —
and then nothing for a week… 🎉

The river had come up to the second step by the time anyone thought of the boat. We carried what
we could to the attic, the bread first and then the books. “You might have asked,” said my aunt,
and sat down on the encyclopaedia. Nobody had an answer to that. In the morning the water was gone
and the garden was full of apples that were not ours.
`;

export default {
  about: "choose custom, paste a letter, type a passage, reload and find the next one",
  units: ["src/core/custom", "src/ui/custom", "src/profile"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", { permissions: ["clipboard-read", "clipboard-write"] });
    const app = page.locator("#app");
    const about = page.locator(".app-about");
    await page.keyboard.press("Escape");
    await page.keyboard.type("custom");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await expect(app).toHaveAttribute("data-screen", "your text");
    await expect(page.getByRole("textbox", { name: "Your text" })).toBeFocused();
    await page.waitForTimeout(400); // The page fades in.
    await shot(page, "empty");

    await page.evaluate((text) => navigator.clipboard.writeText(text), LETTER);
    await page.keyboard.press("ControlOrMeta+V");
    await expect(page.locator(".custom-loss")).toHaveText("Left out: 1 emoji.");
    await shot(page, "pasted");
    await page.keyboard.press("ControlOrMeta+Enter");

    await expect(about).toContainText("passage 1 of 3");
    const first = await words(page);
    expect(first).toContain('"Dear Zoë," it began - and then nothing for a week...');
    await page.keyboard.type(first, { delay: 5 });
    await expect(app).toHaveAttribute("data-screen", "results");
    await expect(page.getByRole("button", { name: /next passage/ })).toBeVisible();

    await page.reload();
    await expect(about).toContainText("passage 2 of 3");
    expect(await words(page)).not.toContain("Dear");
    await shot(page, "second-passage");
  },
};
