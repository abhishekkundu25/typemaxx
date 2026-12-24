/**
 * Draws public/share.png, what a shared link shows: node scripts/build-share-picture.mjs
 * The first line of the film, with the two groups of letters that trip the typist in heat colour.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const font = (name) =>
  readFileSync(
    join(root, `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`),
  ).toString("base64");
const face = (family, name) =>
  `@font-face{font-family:${family};src:url(data:font/woff2;base64,${font(name)});font-weight:300 700}`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
  ${face("UI", "spline-sans")}${face("Mono", "spline-sans-mono")}
  body{margin:0;width:1200px;height:630px;box-sizing:border-box;padding:64px 72px;background:#0f2b2f;color:#eaf3ee;display:flex;flex-direction:column;justify-content:space-between;font-family:UI;-webkit-font-smoothing:antialiased}
  .name{font-size:44px;font-weight:600;letter-spacing:-.02em}
  .line{font:400 86px/1.32 Mono;letter-spacing:-.01em;white-space:pre}
  .line b{font-weight:400;color:#ffb03a}
  .line i{display:inline-block;width:7px;height:92px;margin-left:6px;vertical-align:-18px;background:#ff9a76;border-radius:2px}
  .what{font-size:36px;color:#a3c4c2;letter-spacing:-.01em}
</style>
<div class="name">typemaxx</div>
<div class="line">typing is easy until
some<b>thing</b> trips you<i></i></div>
<div class="what">The typing test that trains your weak spots</div>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, "public/share.png") });
await browser.close();
