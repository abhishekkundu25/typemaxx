import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";
import { beforeAll, expect, test } from "vitest";
import { PAGES } from "./learn/shell.ts";
import { linksOf } from "./site-headers.ts";

let files: ReadonlyMap<string, string>;
/** The lines under each path of the file that Cloudflare reads. */
let rules: ReadonlyMap<string, readonly string[]>;

beforeAll(async () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const made = (await build({
    root,
    logLevel: "silent",
    build: { write: false },
  })) as Rollup.RollupOutput;
  files = new Map(
    made.output.map((f) => [f.fileName, f.type === "chunk" ? f.code : String(f.source)]),
  );
  rules = new Map(
    (files.get("_headers") ?? "").split("\n\n").map((block) => {
      const [path = "", ...lines] = block.split("\n");
      return [path, lines.map((line) => line.trim())];
    }),
  );
}, 60_000);

test("every page names the files that this very build put into it", () => {
  for (const page of ["/", ...PAGES.map((p) => `/${p.path}`)]) {
    const html = files.get(`${page.slice(1)}index.html`) ?? "";
    const loaded = [...html.matchAll(/(?:src|href)="(?:\.\.?\/)*(assets\/[^"]+)"/g)].map(
      ([, name]) => name,
    );
    const hinted = (rules.get(page) ?? []).map((line) => /^Link: <\/([^>]+)>/.exec(line)?.[1]);
    expect(loaded.length, page).toBeGreaterThan(2);
    expect(hinted.toSorted(), page).toEqual(loaded.toSorted());
    for (const name of hinted) expect(files.has(name ?? ""), name).toBe(true);
  }
});

test("only files that are there and have a hash may be kept, and each by its own name", () => {
  const kept = [...rules].filter(([, lines]) => lines.some((l) => l.startsWith("Cache-Control")));
  const assets = [...files.keys()].filter((name) => name.startsWith("assets/"));
  expect(kept.map(([path]) => path).toSorted()).toEqual(
    assets.map((name) => `/${name}`).toSorted(),
  );
  for (const [path, lines] of kept) {
    expect(path).toMatch(/-[\w-]{8}\.\w+$/);
    expect(lines).toEqual(["Cache-Control: public, max-age=31536000, immutable"]);
  }
  // Cloudflare answers for a missing file with the home page. A pattern would have that kept too.
  expect([...rules.keys()].filter((path) => path.includes("*"))).toEqual([]);
});

test("a hint asks for a file the way its tag does", () => {
  const head = `<head>
    <link
      rel="preload"
      as="font"
      type="font/woff2"
      crossorigin
      href="../../assets/a-12345678.woff2"
    />
    <link rel="icon" href="../../icon.svg" />
    <link rel="canonical" href="https://typemaxx.com/learn/x/" />
    <script type="module" crossorigin src="../../assets/b-12345678.js"></script>
    <link rel="modulepreload" crossorigin href="../../assets/c-12345678.js">
    <link rel="stylesheet" href="../../assets/d-12345678.css">
  </head><body><script src="/later.js"></script></body>`;
  expect(linksOf(head, "/learn/x/")).toEqual([
    "</assets/d-12345678.css>; rel=preload; as=style",
    "</assets/b-12345678.js>; rel=preload; as=script; crossorigin",
    "</assets/c-12345678.js>; rel=preload; as=script; crossorigin",
    '</assets/a-12345678.woff2>; rel=preload; as=font; type="font/woff2"; crossorigin',
  ]);
});
