/**
 * Writes the English word lists in src/data/words and the usage table in src/core, and checks
 * every quote in src/data/quotes.json against its source. Run it with
 * `node scripts/build-words.mjs`, or with `--no-quotes` to skip the dozens of books the check
 * reads. Downloads are cached under node_modules/.cache, so a second run is offline. The word
 * sources are pinned by checksum, so every run gives the same files.
 *
 * Ranking: the geometric mean of a word's share of film subtitles and its share of
 * Wikipedia. Subtitles alone push up talk ("yeah", "gonna"), Wikipedia alone pushes up
 * "census" and "genus". A word ranks high only when it is common in both.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const CACHE = at("../node_modules/.cache/typemaxx-words/");
const OUT = at("../src/data/");
const USAGE = at("../src/core/usage-table.ts");

const GITHUB = "https://raw.githubusercontent.com";
const SOURCES = {
  subtitles: {
    url: `${GITHUB}/hermitdave/FrequencyWords/525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/en/en_50k.txt`,
    sha256: "5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458",
  },
  wikipedia: {
    url: `${GITHUB}/IlyaSemenov/wikipedia-word-frequency/db39dac6172f140d1f4798de0a17d1c1b13e150e/results/enwiki-2023-04-13.txt`,
    sha256: "e2071140a49a6c40c732bd68c36836ef13c0978233fb3d5e1b2a3c2d34faef59",
  },
  scowl: {
    url: "https://downloads.sourceforge.net/wordlist/scowl-2020.12.07.tar.gz",
    sha256: "5587667caa20c4891390c2d42dbb4d5c4c3f41bee77af1457ece3ba23fb859cc",
  },
};

const SIZES = { english: 200, "english-1k": 1000, "english-5k": 5000, "english-10k": 10000 };

/**
 * The usage table leaves out grams that come up less often than this in 1,000 characters: the
 * long tail, which is most of the size and 7% of the triples met in a text.
 */
const RAREST = 0.05;
/** Rates are rounded to steps of 10%, so grams of about the same rate share one line. */
const RATE_STEP = 1.1;

/** SCOWL levels up to 50 are words most readers know. Above that come rarities. */
const SCOWL_LEVELS = [10, 20, 35, 40, 50];

/** SCOWL counts letter names and interjections as words, so the short ones are listed here. */
const SHORT_WORDS = new Set(
  "a i am an as at be by do go he if in is it me my no of on or ox so to up us we".split(" "),
);

async function download(name, url, sha256) {
  const path = CACHE + name;
  if (!existsSync(path)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = readFileSync(path);
  if (sha256 && createHash("sha256").update(bytes).digest("hex") !== sha256) {
    throw new Error(`${path} is not the file this script was written for`);
  }
  return bytes;
}

function readCounts(bytes) {
  const counts = new Map();
  let total = 0;
  for (const line of bytes.toString("utf8").split("\n")) {
    const [word, count] = line.split(" ");
    if (!word || !count) continue;
    counts.set(word, Number(count));
    total += Number(count);
  }
  return { share: (word) => (counts.get(word) ?? 0) / total };
}

/** SCOWL files names, abbreviations and contractions apart, so "words" leaves them out. */
function readDictionary(archive) {
  const members = ["english", "american"].flatMap((region) =>
    SCOWL_LEVELS.map((level) => `scowl-2020.12.07/final/${region}-words.${level}`),
  );
  const text = execFileSync("tar", ["-xzOf", archive, ...members], { maxBuffer: 2 ** 26 });
  return new Set(text.toString("latin1").split("\n").filter(isTypeable));
}

const isTypeable = (word) => /^[a-z]+$/.test(word) && (word.length > 2 || SHORT_WORDS.has(word));

/** Space-separated words, "#" comments, "stem*" for every word with that beginning. */
function readRules(name) {
  const entries = readFileSync(at(`build-words/${name}`), "utf8")
    .replace(/#.*/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const exact = new Set(entries.filter((entry) => !entry.endsWith("*")));
  const stems = entries.filter((entry) => entry.endsWith("*")).map((entry) => entry.slice(0, -1));
  return (word) => exact.has(word) || stems.some((stem) => word.startsWith(stem));
}

/** Every fit word with its share of everyday English, most common first. */
async function scoreWords() {
  const { subtitles, wikipedia, scowl } = SOURCES;
  const spoken = readCounts(await download("subtitles.txt", subtitles.url, subtitles.sha256));
  const written = readCounts(await download("wikipedia.txt", wikipedia.url, wikipedia.sha256));
  await download("scowl.tar.gz", scowl.url, scowl.sha256);

  const isBlocked = readRules("blocked.txt");
  const isUnfit = readRules("unfit.txt");

  return [...readDictionary(`${CACHE}scowl.tar.gz`)]
    .filter((word) => !isBlocked(word) && !isUnfit(word))
    .map((word) => ({ word, score: Math.sqrt(spoken.share(word) * written.share(word)) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (a.word < b.word ? -1 : 1));
}

function writeLists(scored) {
  const isLate = readRules("late.txt");
  const ranked = scored.map(({ word }) => word);
  const first = ranked.filter((word) => !isLate(word)).slice(0, SIZES["english-1k"]);
  const taken = new Set(first);
  const words = [...first, ...ranked.filter((word) => !taken.has(word))];

  for (const [name, size] of Object.entries(SIZES)) {
    if (words.length < size) throw new Error(`only ${words.length} words for ${name}`);
    writeFileSync(`${OUT}words/${name}.txt`, `${words.slice(0, size).join(" ")}\n`);
  }
}

/** How often each letter, pair and triple comes up in 1,000 characters, the spaces counted. */
function writeUsage(scored) {
  const found = new Map();
  let characters = 0;
  for (const { word, score } of scored) {
    characters += score * (word.length + 1);
    for (let from = 0; from < word.length; from++) {
      for (let to = from + 1; to <= Math.min(from + 3, word.length); to++) {
        const gram = word.slice(from, to);
        found.set(gram, (found.get(gram) ?? 0) + score);
      }
    }
  }
  const steps = new Map();
  for (const [gram, score] of found) {
    const rate = (score / characters) * 1000;
    if (rate < RAREST) continue;
    const step = Math.round(Math.log(rate) / Math.log(RATE_STEP));
    steps.set(step, [...(steps.get(step) ?? []), gram]);
  }
  const lines = [...steps]
    .sort(([a], [b]) => b - a)
    .map(([step, grams]) => {
      const joined = [1, 2, 3].map((length) => grams.filter((g) => g.length === length).sort());
      return `${Number((RATE_STEP ** step).toPrecision(3))} ${joined.map((g) => g.join("")).join(",")}`;
    });
  writeFileSync(
    USAGE,
    `// Generated by scripts/build-words.mjs. Do not edit.
// Adapted from the word counts named in src/data/SOURCES.md, licence CC BY-SA 4.0.

/** A line for each rate: occurrences per 1,000 characters, then its letters, pairs and triples. */
export const USAGE_TABLE = \`
${lines.join("\n")}
\`;
`,
  );
}

/** Straight quotes, spaced hyphens for dashes, no italics marks and no footnote numbers. */
const plain = (text) =>
  text
    .replace(/\[\d+\]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/_/g, "")
    .replace(/\s*(?:\u2014|--+)\s*/g, " - ")
    .replace(/\s+/g, " ");

async function checkQuotes() {
  const quotes = JSON.parse(readFileSync(`${OUT}quotes.json`, "utf8"));
  const wrong = [];
  for (const { text, author, gutenberg } of quotes) {
    const url = `https://www.gutenberg.org/cache/epub/${gutenberg}/pg${gutenberg}.txt`;
    const book = (await download(`pg${gutenberg}.txt`, url)).toString("utf8");
    const credit = book.match(/^Author: .*$/m)?.[0] ?? "";
    const surname = author.split(" ").at(-1);
    if (!plain(book).includes(text) || !credit.includes(surname)) wrong.push(`${author}: ${text}`);
  }
  if (wrong.length > 0) throw new Error(`not found in the source:\n${wrong.join("\n")}`);
  console.log(`${quotes.length} quotes match their sources`);
}

const scored = await scoreWords();
writeLists(scored);
writeUsage(scored);
if (!process.argv.includes("--no-quotes")) await checkQuotes();
