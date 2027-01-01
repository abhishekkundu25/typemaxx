import type { Plugin } from "vite";

const attribute = (tag: string, name: string): string | undefined =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** What a tag makes the browser load, as the value of a Link header. Undefined for other tags. */
function preload(tag: string, page: string): string | undefined {
  const rel = attribute(tag, "rel");
  const from = attribute(tag, tag.startsWith("<script") ? "src" : "href");
  const as =
    rel === "preload"
      ? attribute(tag, "as")
      : rel === "stylesheet"
        ? "style"
        : rel === "modulepreload" || attribute(tag, "type") === "module"
          ? "script"
          : undefined;
  if (!from || !as) return undefined;
  const { pathname } = new URL(from, `https://typemaxx.com${page}`);
  const type = attribute(tag, "type");
  return [
    `<${pathname}>; rel=preload; as=${as}`,
    ...(rel === "preload" && type ? [`type="${type}"`] : []),
    // Has to be as in the tag, or the browser loads the file a second time.
    ...(/\scrossorigin\b/.test(tag) ? ["crossorigin"] : []),
  ].join("; ");
}

/** The Link headers of a finished page: what its head loads, what it is drawn with first. */
export function linksOf(html: string, page: string): readonly string[] {
  const tags = (html.split("</head>")[0] ?? "").match(/<(?:link|script)\s[^>]*>/g) ?? [];
  const links = tags.flatMap((tag) => preload(tag, page) ?? []);
  const rank = (link: string) =>
    ["style", "script", "font"].findIndex((as) => link.includes(`as=${as}`));
  return [...new Set(links)].sort((a, b) => rank(a) - rank(b));
}

/** Cloudflare reads no more rules than this from the file. */
const MOST_RULES = 100;
const HASHED = /^assets\/.+-[\w-]{8}\.\w+$/;

/**
 * Writes `_headers`, which Cloudflare serves the site with. It is made from the files of the same
 * build, so that the names agree.
 *
 * - The pages name what they load. Cloudflare turns these Link headers into Early Hints.
 * - Every file with a hash in its name may be kept for good. Without that a browser asks for a
 *   hinted file twice. The files are listed one by one: `/assets/*` would also hold for a file that
 *   is not there, and Cloudflare answers for that one with the home page.
 */
export function siteHeaders(): Plugin {
  return {
    name: "typemaxx-site-headers",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const names = Object.keys(bundle);
        const kept = names.filter((name) => HASHED.test(name));
        const rules = new Map(
          kept.map((name) => [`/${name}`, ["Cache-Control: public, max-age=31536000, immutable"]]),
        );
        for (const file of Object.values(bundle)) {
          if (file.type !== "asset" || !file.fileName.endsWith("index.html")) continue;
          const page = `/${file.fileName.slice(0, -"index.html".length)}`;
          const links = linksOf(String(file.source), page);
          if (links.length === 0) this.error(`${page} loads nothing to hint at`);
          for (const link of links) {
            const name = /^<\/([^>]+)>/.exec(link)?.[1] ?? "";
            if (!kept.includes(name)) this.error(`${page} hints at ${name}, which cannot be kept`);
          }
          rules.set(
            page,
            links.map((link) => `Link: ${link}`),
          );
        }
        if (rules.size > MOST_RULES) this.error(`${rules.size} rules, and Cloudflare reads 100`);
        const text = [...rules].sort(([a], [b]) => (a < b ? -1 : 1));
        this.emitFile({
          type: "asset",
          fileName: "_headers",
          source: text.map(([path, lines]) => [path, ...lines].join("\n  ")).join("\n\n"),
        });
      },
    },
  };
}
