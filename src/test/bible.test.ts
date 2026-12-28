import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { findVerses, referenceFor, versesOnHand } from "../lib/bible";
import { books } from "../lib/books";
import {
  firstVerses,
  readyBundles,
  soundsInDanger,
  topicFor,
  topics,
  wellKnown,
} from "../lib/picks";
import { demoVerses } from "../lib/verses";

const read = (code: string): string[][] =>
  JSON.parse(readFileSync(`public/bible/bsb/${code}.json`, "utf8"));

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => ({
    ok: true,
    json: async () => read(url.replace(/.*\/|\.json/g, "")),
  }));
});

describe("The Bible text", () => {
  it("has every book, chapter and verse", () => {
    let verses = 0;
    for (const { code, chapters } of books) {
      const book = read(code);
      expect(book, code).toHaveLength(chapters);
      for (const chapter of book) verses += chapter.length;
    }
    expect(books).toHaveLength(66);
    expect(verses).toBe(31102);
  });
  it("starts psalms with the verse, not the title", () => {
    expect(read("PSA")[22]?.[0]).toBe("The LORD is my shepherd; I shall not want.");
    expect(read("PSA").flat().join(" ")).not.toMatch(/Selah|For the choirmaster/i);
  });
  it("can find every verse Memible suggests", async () => {
    const ids = [
      ...firstVerses,
      ...wellKnown,
      ...readyBundles.flatMap((bundle) => bundle.verseIds),
      ...topics.flatMap((topic) => topic.verseIds),
    ];
    const found = await findVerses(ids);
    expect(found).toHaveLength(ids.length);
    for (const verse of found) expect(verse.text.length, verse.id).toBeGreaterThan(10);
    // Out of date? Run scripts/keep-suggested.mjs.
    expect(versesOnHand(ids)).toEqual(found);
  });
  it("words the demo verses exactly as the Bible does", async () => {
    const demo = demoVerses(new Date());
    const found = await findVerses(demo.map((verse) => verse.id));
    expect(demo.map(({ id, reference, text }) => ({ id, reference, text }))).toEqual(
      found.map(({ id, reference, text }) => ({ id, reference, text })),
    );
  });
  it("writes references the way people do", () => {
    expect(referenceFor("PSA", 34, [3, 1, 2, 5])).toBe("Psalm 34:1–3, 5");
  });
});

describe("What's on your mind", () => {
  it("finds verses for what people type", () => {
    const typed: Record<string, string> = {
      "I got a new job": "new",
      "my grandma died": "loss",
      "I feel so lonely": "alone",
      "I keep yelling at my kids": "temper",
    };
    for (const [text, id] of Object.entries(typed)) expect(topicFor(text)?.id, text).toBe(id);
    expect(topicFor("asdf")).toBeUndefined();
  });
  it("shows someone in danger a person to call, not verses", () => {
    for (const text of ["I want to die", "thinking about suicide", "I don't want to be here"]) {
      expect(soundsInDanger(text), text).toBe(true);
      expect(topicFor(text)).toBeUndefined();
    }
    expect(soundsInDanger("I'm dying to start my new job")).toBe(false);
  });
});
