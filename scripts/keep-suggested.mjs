/**
 * Copies the words of every verse Memible suggests into the app, so they show at once instead of
 * waiting for whole books to load. Run it after changing src/lib/picks.ts or the Bible text:
 *
 *   node scripts/keep-suggested.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { firstVerses, readyBundles, topics, wellKnown } from "../src/lib/picks.ts";

const ids = new Set([
  ...firstVerses,
  ...wellKnown,
  ...readyBundles.flatMap(({ verseIds }) => verseIds),
  ...topics.flatMap(({ verseIds }) => verseIds),
]);
const words = {};
for (const id of [...ids].sort()) {
  const [book, chapter, verse] = id.split(".");
  const text = JSON.parse(readFileSync(`public/bible/bsb/${book}.json`, "utf8"));
  words[id] = text[chapter - 1][verse - 1];
}
writeFileSync("src/lib/suggested.json", `${JSON.stringify(words, null, 2)}\n`);
console.log(`${ids.size} verses kept`);
