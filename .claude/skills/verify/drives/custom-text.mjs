const LETTER = `“Dear Zoë,” it began —
and then nothing for a week… 🎉

The river had come up to the second step by the time anyone thought of the boat. We carried what
we could to the attic, the bread first and then the books. “You might have asked,” said my aunt,
and sat down on the encyclopaedia. Nobody had an answer to that. In the morning the water was gone
and the garden was full of apples that were not ours.
`;

export default {
  about: "paste a letter, type its first passage, find the second one next; empty and in the light",
  units: ["src/core/custom", "src/ui/custom"],
  // On the harness page until the app has the mode.
  async drive({ open, words, shot, expect }) {
    const page = await open("/harness/custom.html", {
      viewport: { width: 1440, height: 900 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const field = page.getByRole("textbox", { name: "Your text" });
    await expect(field).toBeFocused();
    await page.evaluate((text) => navigator.clipboard.writeText(text), LETTER);
    await page.keyboard.press("ControlOrMeta+V");
    await expect(page.locator(".custom-loss")).toHaveText("Left out: 1 emoji.");
    await expect(page.locator(".custom-next-words")).toContainText('"Dear Zoë," it began - and');
    await page.waitForTimeout(400);
    await shot(page, "dark");

    await page.keyboard.press("ControlOrMeta+Enter");
    await page.keyboard.type(await words(page));
    await expect(page.locator(".custom-next-label")).toHaveText("next, 2 of 3");
    await page.keyboard.press("ControlOrMeta+Enter");
    expect(await words(page)).not.toContain("Dear");

    const light = await open("/harness/custom.html?theme=porcelain&case=half", {
      viewport: { width: 1440, height: 900 },
    });
    await expect(light.locator(".custom-next-label")).toHaveText("next, 13 of 36");
    await light.waitForTimeout(400);
    await shot(light, "light");

    const phone = await open("/harness/custom.html?theme=porcelain", {
      viewport: { width: 360, height: 740 },
      hasTouch: true,
      isMobile: true,
    });
    await phone.waitForTimeout(400);
    await shot(phone, "empty-phone");
  },
};
