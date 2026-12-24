import type { Plugin } from "vite";
import { USAGE_TABLE } from "../core/usage-table.ts";

/** Every page a search engine should know, home first. A test holds public/sitemap.xml to it. */
export const SITE = "https://typemaxx.com";
export const PAGES = [
  { path: "learn/slow-letter-pairs/", name: "How to practise slow letter pairs" },
  { path: "learn/reading-ahead/", name: "How to read ahead while you type" },
  { path: "learn/creamy-keyboard-sounds/", name: "Type with creamy keyboard sounds" },
  { path: "learn/how-to-type-faster/", name: "How to type faster, and what is proven" },
  {
    path: "learn/monkeytype-keybr-comparison/",
    name: "How typemaxx compares with Monkeytype and Keybr",
  },
] as const;

const PICTURE_WORDS =
  "The words 'typing is easy until something trips you', with th and ing in amber";

/** The text of an element or attribute in the page's own head. */
const find = (html: string, pattern: RegExp, what: string): string => {
  const found = pattern.exec(html)?.[1];
  if (!found) throw new Error(`a page has no ${what}`);
  return found;
};

/** What a search result and a shared link show. It all follows from the page's title and description. */
function head(html: string, path: string): string {
  const title = find(html, /<title>([^<]+)<\/title>/, "title");
  const description = find(html, /<meta name="description" content="([^"]+)"/, "description");
  const meta = (kind: "property" | "name", key: string, value: string) =>
    `<meta ${kind}="${key}" content="${value}" />`;
  return [
    `<link rel="canonical" href="${SITE}/${path}" />`,
    meta("property", "og:type", path === "" ? "website" : "article"),
    meta("property", "og:site_name", "typemaxx"),
    meta("property", "og:title", title),
    meta("property", "og:description", description),
    meta("property", "og:url", `${SITE}/${path}`),
    meta("property", "og:image", `${SITE}/share.png`),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("property", "og:image:alt", PICTURE_WORDS),
    meta("name", "twitter:card", "summary_large_image"),
  ].join("\n    ");
}

const TOP = `<header class="learn-top">
      <a class="learn-name" href="/">typemaxx</a>
      <a class="learn-start" href="/">start typing</a>
    </header>`;

/** The other pages, by name. */
const links = (path: string): string => `<ul>
        ${PAGES.filter((p) => p.path !== path)
          .map((p) => `<li><a href="/${p.path}">${p.name}</a></li>`)
          .join("\n        ")}
      </ul>`;

const foot = (path: string): string => `<footer class="learn-foot">
      <h2>Read next</h2>
      ${links(path)}
      <p>typemaxx is a free typing test and trainer with no account and no ads. <a href="/">Start typing</a></p>
    </footer>`;

/** The ten commonest grams of a length, as rows. From the same table that ranks weak spots. */
function usageRows(length: 2 | 3): string {
  const grams = USAGE_TABLE.trim()
    .split("\n")
    .flatMap((line) => {
      const [rate = "", ...names] = line.split(/[ ,]/);
      const run = names[length - 1] ?? "";
      return Array.from({ length: run.length / length }, (_, i) => ({
        gram: run.slice(i * length, (i + 1) * length),
        rate: Number(rate),
      }));
    });
  return grams
    .slice(0, 10)
    .map(
      ({ gram, rate }) =>
        `<tr><th scope="row"><span class="learn-gram">${gram}</span></th><td>${rate < 10 ? rate.toFixed(1) : Math.round(rate)}</td></tr>`,
    )
    .join("");
}

/** Completes the home page and the pages in learn/. The harness pages are left alone. */
export function pageShell(): Plugin {
  return {
    name: "typemaxx-page-shell",
    transformIndexHtml: {
      order: "pre",
      handler(html, { path }) {
        const at = path.replace(/^\//, "").replace(/index\.html$/, "");
        if (at !== "" && !PAGES.some((p) => p.path === at)) return html;
        return html
          .replace("</head>", `  ${head(html, at)}\n  </head>`)
          .replace("<!-- more -->", links(at))
          .replace('<tbody data-usage="2">', `<tbody>${usageRows(2)}`)
          .replace('<tbody data-usage="3">', `<tbody>${usageRows(3)}`)
          .replace("<!-- top -->", TOP)
          .replace("<!-- foot -->", foot(at));
      },
    },
  };
}
