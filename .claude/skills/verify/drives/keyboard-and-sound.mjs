/** Notes every piece of the recording that is played. The browser itself is muted. */
function listen() {
  window.played = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.played.push(args[1] ?? 0);
    start.apply(this, args);
  };
}

export default {
  about: "turn on the recorded keys and hear each go down and up, then see the keys light up",
  units: ["src/ui/sound", "src/ui/keyboard"],
  async drive({ open, words, shot, expect }) {
    const page = await open("/", { storage: { settings: { mode: "words", count: 10 } } });
    await page.context().addInitScript(listen);
    await page.clock.install();
    await page.reload();
    await expect(page.locator(".stage-line").first()).toBeVisible();
    const played = () => page.evaluate(() => window.played.splice(0).length);

    const [first, second] = await words(page);
    await page.keyboard.press(first);
    await page.waitForTimeout(200);
    expect(await played()).toBe(0);

    await page.mouse.move(300, 300);
    await page.mouse.move(310, 310);
    const recording = page.waitForResponse(/creamy.*\.flac/);
    await page.getByRole("button", { name: /^sound/ }).click();
    await recording;
    await expect(page.getByRole("button", { name: /^sound/ })).toHaveText("sound creamy");
    // On a busy machine the recording takes a while to unpack, and a key from before it is skipped.
    await expect
      .poll(async () => {
        await page.keyboard.press(second);
        await page.keyboard.press("Backspace");
        return played();
      })
      .toBeGreaterThan(0);
    await page.waitForTimeout(300);
    await played();
    await page.keyboard.down(second);
    await expect.poll(played).toBe(1);
    // A tap without a key to let go of comes up by itself after 80 ms. This one is held.
    await page.waitForTimeout(250);
    expect(await played()).toBe(0);
    await page.keyboard.up(second);
    await expect.poll(played).toBe(1);

    await page.keyboard.press("Escape");
    await page.keyboard.type("on-screen");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    const board = page.locator(".app-test .keyboard");
    await expect(board).toBeVisible();
    // A key is lit for a moment only. With the clock stopped it stays, long enough for a picture.
    const lit = board.locator(".is-pressed, .is-wrong");
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.keyboard.type("?");
    await expect(lit).toHaveCount(2);
    // Not what the text asks for, so the key itself is red. Shift belongs to the free hand.
    await expect(board.locator(".is-wrong")).toHaveText("?/");
    await expect(board.locator(".keyboard-shift-left")).toHaveClass(/is-pressed/);
    await shot(page, "question-mark-with-shift");
    await page.clock.runFor(500);
    await expect(lit).toHaveCount(0);
    await page.clock.resume();

    await page.mouse.move(400, 300);
    await page.mouse.move(410, 310);
    await page.getByRole("button", { name: /^sound/ }).click();
    await expect(page.getByRole("button", { name: /^sound/ })).toHaveText("sound off");
    await page.waitForTimeout(300);
    await played();
    await page.keyboard.press("a");
    await page.waitForTimeout(200);
    expect(await played()).toBe(0);
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem("fettle:settings"))),
    ).toMatchObject({ sound: "off", keyboard: true });
  },
};
