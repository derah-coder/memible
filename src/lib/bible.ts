import { books } from "./books";
import suggested from "./suggested.json";

/** Which Bible the words come from. */
export type Version = "BSB" | "ESV";
export type BibleVerse = { id: string; reference: string; text: string; version: Version };

/** Verse ids look like "PSA.34.1". A joined passage is "PSA.100.1-5". */
export type Place = { book: string; chapter: number; verse: number };
export function placeOf(id: string): Place {
  const [book = "", chapter = "1", verse = "1"] = id.split(".");
  return { book, chapter: Number(chapter), verse: Number.parseInt(verse, 10) };
}

/** Every verse on a card: five for "PSA.100.1-5", otherwise just the one. */
export function versesIn(id: string): string[] {
  const [book, chapter, range = ""] = id.split(".");
  const [from = 1, to = from] = range.split("-").map(Number);
  return Array.from({ length: to - from + 1 }, (_, i) => `${book}.${chapter}.${from + i}`);
}

function bookName(code: string): string {
  if (code === "PSA") return "Psalm";
  return books.find((book) => book.code === code)?.name ?? code;
}

/** 1, 2, 3, 5 reads as "1–3, 5". */
export function rangeLabel(verses: number[]): string {
  const runs: [number, number][] = [];
  for (const verse of [...verses].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1];
    if (last && last[1] === verse - 1) last[1] = verse;
    else runs.push([verse, verse]);
  }
  return runs.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(", ");
}

export function referenceFor(book: string, chapter: number, verses: number[]): string {
  return `${bookName(book)} ${chapter}:${rangeLabel(verses)}`;
}

/** A quote mark without its partner belongs to a longer speech, so it is left off the card. */
export function tidyQuotes(text: string): string {
  const opens = text.match(/“/g)?.length ?? 0;
  const closes = text.match(/”/g)?.length ?? 0;
  if (opens === closes) return text;
  return opens > closes ? text.replace(/^“/, "") : text.replace(/”$/, "");
}

const loaded = new Map<string, Promise<string[][]>>();

/** One book of the Berean Standard Bible: chapters, then verses. Loaded once, when first needed. */
export function loadBook(code: string): Promise<string[][]> {
  const known = loaded.get(code);
  if (known) return known;
  const book = fetch(`/bible/bsb/${code}.json`).then((response) => {
    if (!response.ok) throw new Error(`Could not load ${code}`);
    return response.json() as Promise<string[][]>;
  });
  loaded.set(code, book);
  book.catch(() => loaded.delete(code)); // Try again next time.
  return book;
}

function verseFrom(id: string, text: string): BibleVerse {
  const { book, chapter, verse } = placeOf(id);
  return {
    id,
    reference: referenceFor(book, chapter, [verse]),
    text: tidyQuotes(text),
    version: "BSB",
  };
}

/** Verses whose words came with the app, or nothing if any of them has to be loaded. */
export function versesOnHand(ids: string[]): BibleVerse[] | undefined {
  const words: Record<string, string | undefined> = suggested;
  const found: BibleVerse[] = [];
  for (const id of ids) {
    const text = words[id];
    if (!text) return undefined;
    found.push(verseFrom(id, text));
  }
  return found;
}

/** Looks up verses by id, keeping their order. */
export async function findVerses(ids: string[]): Promise<BibleVerse[]> {
  return Promise.all(
    ids.map(async (id) => {
      const { book, chapter, verse } = placeOf(id);
      const text = (await loadBook(book))[chapter - 1]?.[verse - 1];
      if (!text) throw new Error(`No verse ${id}`);
      return verseFrom(id, text);
    }),
  );
}

export async function countVerses(book: string, chapter: number): Promise<number> {
  return (await loadBook(book))[chapter - 1]?.length ?? 0;
}
