import { expect, type Page, test } from "@playwright/test";

interface Played {
  readonly from: number;
  readonly length: number;
  readonly at: number;
}

/** Opens the app with the recorded keyboard on, and writes down everything it plays. */
async function open(page: Page, sound = "creamy") {
  await page.addInitScript((voice) => {
    localStorage.setItem(
      "fettle:settings",
      JSON.stringify({ mode: "words", count: 10, sound: voice }),
    );
    const played: object[] = [];
    Object.assign(window, { played });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, from = 0, length = 0) {
      played.push({ from, length, at: performance.now() });
      start.call(this, when, from, length);
    };
  }, sound);
  const downloads: string[] = [];
  page.on("request", (r) => r.url().endsWith("creamy.flac") && downloads.push(r.url()));
  await page.goto("/");
  await expect(page.locator(".stage-line").first()).toBeVisible();
  return downloads;
}
const played = (page: Page) =>
  page.evaluate(() => (window as unknown as { played: Played[] }).played.splice(0));
const text = async (page: Page) => (await page.locator("#stage-text").textContent()) ?? "";

test("a key sounds going down, is silent while it is held, and sounds coming up", async ({
  page,
}) => {
  const loaded = page.waitForResponse(/creamy\.flac$/);
  await open(page);
  await loaded;
  const [a = "", b = ""] = await text(page);
  // The first key opens the audio device.
  await page.keyboard.press(a);
  await expect.poll(async () => (await played(page)).length).toBeGreaterThan(0);
  await page.waitForTimeout(150);
  await played(page);

  await page.keyboard.down(b);
  const down = await played(page);
  expect(down).toHaveLength(1);
  await page.waitForTimeout(200);
  await page.keyboard.down(b);
  await page.keyboard.down(b);
  expect(await played(page)).toEqual([]);
  await page.keyboard.up(b);
  const up = await played(page);
  expect(up).toHaveLength(1);
  // Another piece of the recording, and a shorter one.
  expect(up[0]?.from).toBeGreaterThan(down[0]?.from ?? 0);
  expect(up[0]?.length).toBeLessThan(down[0]?.length ?? 0);
});

test("the recording starts and ends each key cleanly", async ({ page }) => {
  await open(page);
  const keys = await page.evaluate(async () => {
    const at = "/src/ui/sound/creamy-takes.ts";
    const { TAKES } = (await import(at)) as typeof import("../../src/ui/sound/creamy-takes.ts");
    const data = await (await fetch("/src/ui/sound/creamy.flac")).arrayBuffer();
    const buffer = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(data);
    const all = buffer.getChannelData(0);
    return Object.values(TAKES)
      .flat()
      .flatMap(([press, long, release, short]) => [
        [press, long],
        [release, short],
      ])
      .map(([from = 0, length = 0]) => {
        const part = all.slice(Math.round(from * 48_000), Math.round((from + length) * 48_000));
        const peak = part.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        const attack = part.findIndex((v) => Math.abs(v) >= peak / 4) / 48;
        return { peak, attack, end: Math.abs(part.at(-1) ?? 1) };
      });
  });
  expect(keys.length).toBe(82);
  for (const { peak, attack, end } of keys) {
    expect(peak).toBeGreaterThan(0.03);
    expect(peak).toBeLessThan(1);
    // Heard within two milliseconds of the key.
    expect(attack).toBeLessThan(2);
    expect(end).toBeLessThan(0.004);
  }
});

test("nothing is downloaded until the sound is on, and one click turns it on", async ({ page }) => {
  const downloads = await open(page, "off");
  const [a = "", b = ""] = await text(page);
  await page.keyboard.press(a);
  await page.waitForTimeout(200);
  expect(downloads).toEqual([]);
  expect(await played(page)).toEqual([]);

  await page.mouse.move(300, 300);
  await page.mouse.move(320, 320, { steps: 3 });
  const sound = page.getByRole("button", { name: /^sound/ });
  await sound.click();
  await expect(sound).toHaveText("sound creamy");
  // It lets itself be heard at once, down and up.
  await expect.poll(async () => (await played(page)).length).toBeGreaterThan(0);
  expect(downloads).toHaveLength(1);
  await page.waitForTimeout(200);
  await played(page);
  await page.keyboard.press(b);
  expect(await played(page)).toHaveLength(2);
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 320, { steps: 3 });
  await sound.click();
  await expect(sound).toHaveText("sound off");
});
