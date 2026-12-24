import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PAGES, pageShell, SITE } from "./shell.ts";

const root = new URL("../../", import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), "utf8");
const all = ["", ...PAGES.map((p) => p.path)];
/** A page as it is served, with its frame. */
const served = (path: string): string => {
  const { transformIndexHtml } = pageShell();
  if (typeof transformIndexHtml !== "object") throw new Error("no hook");
  const shell = transformIndexHtml.handler as unknown as (h: string, c: { path: string }) => string;
  return shell(read(`${path}index.html`), { path: `/${path}index.html` });
};
const one = (html: string, pattern: RegExp): string => {
  const found = [...html.matchAll(pattern)];
  expect(found, String(pattern)).toHaveLength(1);
  return found[0]?.[1] ?? "";
};

test("the list, the folder and the sitemap name the same pages", () => {
  expect(
    readdirSync(new URL("learn/", root))
      .map((d) => `learn/${d}/`)
      .sort(),
  ).toEqual(PAGES.map((p) => p.path).sort());
  const listed = [...read("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(listed).toEqual(all.map((path) => `${SITE}/${path}`));
  expect(read("public/robots.txt")).toContain(`Sitemap: ${SITE}/sitemap.xml`);
});

test("every page says once what it is, in a length a search result can show", () => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const path of all) {
    const html = served(path);
    const title = one(html, /<title>([^<]+)<\/title>/g);
    const description = one(html, /<meta name="description" content="([^"]+)"/g);
    expect(title.length, title).toBeLessThanOrEqual(65);
    expect(title).toContain("typemaxx");
    expect(description.length, description).toBeLessThanOrEqual(160);
    one(html, /<h1[^>]*>([^<]+)<\/h1>/g);
    expect(one(html, /<link rel="canonical" href="([^"]+)"/g)).toBe(`${SITE}/${path}`);
    expect(one(html, /property="og:title" content="([^"]+)"/g)).toBe(title);
    expect(one(html, /property="og:image" content="([^"]+)"/g)).toBe(`${SITE}/share.png`);
    expect(html).not.toMatch(/<!-- |data-usage/);
    titles.add(title);
    descriptions.add(description);
  }
  expect([titles.size, descriptions.size]).toEqual([all.length, all.length]);
});

test("links inside the site lead to pages that exist, and to modes that do", async () => {
  const { settingsFromLink } = await import("../settings/link.ts");
  for (const path of all) {
    for (const [, href = ""] of served(path).matchAll(/<a [^>]*href="(\/[^"]*)"/g)) {
      const [to = "", search = ""] = href.slice(1).split("?");
      expect(all, `${path} links to ${href}`).toContain(to);
      if (search) expect(Object.keys(settingsFromLink(search)), href).toHaveLength(1);
    }
  }
});

test("the shared picture has the size the pages claim", () => {
  const png = readFileSync(new URL("public/share.png", root));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
});
