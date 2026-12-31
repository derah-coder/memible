import { describe, expect, it } from "vitest";
import type { BibleVerse } from "../lib/bible";
import { dayKey, parseDay, shiftDays } from "../lib/days";
import {
  addCards,
  addVerses,
  bundleLine,
  finishVerse,
  levelFor,
  nameIn,
  newProgress,
  removeVerse,
  startDay,
  todaysCards,
  type Progress,
} from "../lib/plan";
import { demoVerses } from "../lib/verses";

const first = parseDay("2026-12-28");
const on = (day: number) => shiftDays(first, day);
const psalm = (...numbers: number[]): BibleVerse[] =>
  numbers.map((n) => ({
    id: `PSA.100.${n}`,
    reference: `Psalm 100:${n}`,
    text: `These are the words of verse ${n}.`,
    version: "BSB",
  }));
const single = (id: string): BibleVerse => ({
  id,
  reference: id,
  text: "A verse on its own.",
  version: "BSB",
});
const cards = (progress: Progress, day: number) =>
  todaysCards(startDay(progress, on(day)), on(day)).map((verse) => verse.id);
/** Opens the app on a day and says everything on it. */
const sayAll = (progress: Progress, day: number): Progress =>
  todaysCards(startDay(progress, on(day)), on(day)).reduce(
    (next, verse) => finishVerse(next, verse.id, false, on(day)).progress,
    startDay(progress, on(day)),
  );

describe("Bundles", () => {
  const added = addVerses(newProgress(), psalm(1, 2, 3), first, { name: "Psalm 100" });

  it("starts with one verse and opens the next after three different days", () => {
    expect(added.count).toBe(3);
    let progress = added.progress;
    expect(cards(progress, 0)).toEqual(["PSA.100.1"]);
    expect(bundleLine(progress, progress.verses[0]!, first)).toBe("Day 1 of 3, then verse 2 opens");
    progress = sayAll(progress, 0);
    expect(cards(progress, 0)).toEqual(["PSA.100.1"]); // Twice more today.
    progress = sayAll(progress, 1);
    expect(progress.queue).toEqual(["PSA.100.2", "PSA.100.3"]);
    progress = sayAll(progress, 4);
    expect(progress.queue).toEqual(["PSA.100.3"]);
    expect(cards(progress, 5)).toEqual(["PSA.100.2"]);
  });
  it("counts one day only once, however often it is said", () => {
    let progress = added.progress;
    for (let i = 0; i < 4; i++) {
      progress = finishVerse(progress, "PSA.100.1", false, first).progress;
    }
    expect(progress.verses[0]?.said).toBe(1);
    expect(progress.queue).toHaveLength(2);
  });
  it("becomes one card once every verse is learned", () => {
    let progress = added.progress;
    for (let day = 0; day < 40 && progress.verses.length > 1; day++) {
      progress = sayAll(progress, day);
    }
    expect(progress.verses.map(({ id, reference }) => [id, reference])).toEqual([
      ["PSA.100.1-3", "Psalm 100"],
    ]);
    expect(progress.bundles).toEqual([]);
    expect(progress.verses[0]?.text).toBe(
      "These are the words of verse 1. These are the words of verse 2. These are the words of verse 3.",
    );
  });
  it("puts new verses ahead of a bundle already started, without stopping it", () => {
    const more = addVerses(added.progress, [single("JHN.3.16"), single("JHN.3.17")], first);
    expect(more.progress.queue).toEqual(["JHN.3.17", "PSA.100.2", "PSA.100.3"]);
    const alone = addVerses(added.progress, [single("JHN.3.16")], first).progress;
    expect(cards(alone, 0)).toEqual(["PSA.100.1", "JHN.3.16"]);
    expect(bundleLine(alone, alone.verses[0]!, first)).toBe("Day 1 of 3, then verse 2 opens");
  });
  it("opens the next verse when the one being learned is removed", () => {
    const progress = removeVerse(added.progress, "PSA.100.1");
    expect(cards(progress, 0)).toEqual(["PSA.100.2"]);
    expect(progress.bundles[0]?.verseIds).toEqual(["PSA.100.2", "PSA.100.3"]);
  });
  it("adds nothing twice", () => {
    expect(addVerses(added.progress, psalm(1, 2), first).count).toBe(0);
  });
  describe("a finished passage", () => {
    let done = added.progress;
    for (let day = 0; day < 40 && done.verses.length > 1; day++) done = sayAll(done, day);

    it("already has all of its verses", () => {
      expect(addVerses(done, psalm(1, 2, 3), on(50)).count).toBe(0);
      const more = addVerses(done, psalm(1, 2, 3, 4, 5), on(50), { name: "Psalm 100" });
      expect(more.count).toBe(2);
      expect(more.progress.bundles[0]?.verseIds).toEqual(["PSA.100.4", "PSA.100.5"]);
      expect(more.progress.bundles[0]?.name).toBe("Psalm 100:4–5");
    });
    it("comes back as one card when it was removed", () => {
      const gone = removeVerse(done, "PSA.100.1-3");
      const back = addVerses(gone, psalm(1, 2, 3), on(50), { name: "Psalm 100" });
      expect(back.count).toBe(3);
      expect(back.progress.verses.map(({ id, said }) => [id, said])).toEqual([["PSA.100.1-3", 3]]);
      expect(back.progress.removed).toEqual([]);
      expect(back.progress.bundles).toEqual([]);
    });
  });
  it("names the finished card after the verses that are left", () => {
    let progress = removeVerse(added.progress, "PSA.100.3");
    for (let day = 0; day < 40 && progress.verses.length > 1; day++) {
      progress = sayAll(progress, day);
    }
    expect(progress.verses[0]?.reference).toBe("Psalm 100:1–2");
  });
});

describe("Old verses", () => {
  const { progress } = addVerses(newProgress(), psalm(1, 2, 3), first, { old: true });

  it("bring back one a day, from memory first", () => {
    expect(cards(progress, 0)).toEqual(["PSA.100.1"]);
    expect(levelFor(progress, progress.verses[0]!, first)).toBe("Memory");
    expect(cards(sayAll(progress, 0), 1)).toEqual(["PSA.100.2"]);
  });
  it("skip ahead when still known, and start over when not", () => {
    const due = (missed: boolean) =>
      finishVerse(progress, "PSA.100.1", missed, first).progress.verses[0]?.due;
    expect(due(false)).toBe(dayKey(on(21)));
    expect(due(true)).toBe(dayKey(on(1)));
  });
});

/** Opens the app every day, says whatever is there, and notes the days each time. */
function live(progress: Progress, days: number) {
  const said: number[] = [];
  for (let day = 0; day < days; day++) {
    progress = startDay(progress, on(day));
    if (progress.welcome?.day === dayKey(on(day))) throw new Error(`Welcomed back on day ${day}`);
    if (todaysCards(progress, on(day)).length > 0) said.push(day);
    progress = sayAll(progress, day);
  }
  return { progress, said };
}

describe("The return days, for someone who never misses", () => {
  it("take one verse all the way to once a year", () => {
    const one = addVerses(newProgress(), [single("JHN.3.16")], first).progress;
    const { said, progress } = live(one, 1100);
    const waits = said.slice(1).map((day, i) => day - (said[i] ?? 0));
    expect(waits.slice(0, 4)).toEqual([1, 3, 7, 21]);
    expect(Math.round((waits[4] ?? 0) / 30.4)).toBe(2);
    expect(Math.round((waits[5] ?? 0) / 30.4)).toBe(6);
    expect(waits.slice(6).map((days) => Math.floor(days / 365))).toEqual([1, 1]);
    expect(progress.verses[0]?.step).toBeGreaterThanOrEqual(6);
  });
  it("move an old verse and a finished passage on too", () => {
    const old = addVerses(newProgress(), [single("JHN.3.16")], first, { old: true }).progress;
    expect(live(old, 400).progress.verses[0]?.step).toBeGreaterThanOrEqual(5);
    const bundle = addVerses(newProgress(), psalm(1, 2), first, { name: "Psalm 100" }).progress;
    expect(live(bundle, 500).progress.verses.map(({ step }) => step >= 5)).toEqual([true]);
  });
});

describe("Coming and going", () => {
  it("only calls it a break when a card has waited two weeks", () => {
    const one = sayAll(addVerses(newProgress(), [single("JHN.3.16")], first).progress, 0);
    expect(startDay(one, on(14)).welcome).toBeUndefined(); // It was due on day 1.
    expect(startDay(one, on(15)).welcome?.ids).toEqual(["JHN.3.16"]);
  });
  it("still brings back one old verse a day after time away", () => {
    const ids = Array.from({ length: 12 }, (_, i) => single(`JHN.1.${i + 1}`));
    const { progress } = addVerses(newProgress(), ids, first, { old: true });
    for (const start of [progress, sayAll(progress, 0)]) {
      let next = start;
      const left = start.verses.filter((verse) => verse.lastSaid === "").length;
      for (let day = 7; day < 7 + left; day++) {
        next = startDay(next, on(day));
        expect(
          todaysCards(next, on(day)).filter((v) => v.lastSaid === ""),
          `day ${day}`,
        ).toHaveLength(1);
        expect(startDay(next, on(day))).toBe(next);
        next = sayAll(next, day);
      }
      expect(next.verses.every((verse) => verse.lastSaid !== "")).toBe(true);
    }
  });
  it("makes the first day after a long break a short and easier one", () => {
    const progress = startDay(newProgress(demoVerses(first)), on(40));
    const today = todaysCards(progress, on(40));
    expect(today).toHaveLength(3);
    expect(today.some((verse) => verse.id === "PHP.4.13")).toBe(false);
    for (const verse of today) expect(levelFor(progress, verse, on(40))).not.toBe("Memory");
    const rest = progress.verses.filter((verse) => !today.includes(verse) && verse.step < 6);
    for (const verse of rest) {
      expect(verse.due > dayKey(on(40)) && verse.due <= dayKey(on(48)), verse.id).toBe(true);
    }
    // Opening the app again that day changes nothing.
    expect(startDay(progress, on(40))).toBe(progress);
  });
  it("picks up where it left off when a removed verse is added again", () => {
    const before = newProgress(demoVerses(first));
    const gone = removeVerse(before, "PSA.119.11");
    expect(gone.verses).toHaveLength(7);
    const verse = before.verses[0]!;
    const back = addVerses(gone, [verse], first).progress;
    expect(back.verses.find(({ id }) => id === verse.id)?.said).toBe(5);
    expect(back.removed).toEqual([]);
  });
  it("leaves the date alone when a verse is said ahead of time", () => {
    const before = newProgress(demoVerses(first));
    const due = before.verses.find(({ id }) => id === "PSA.46.10")?.due;
    const known = finishVerse(before, "PSA.46.10", false, first).progress;
    expect(known.verses.find(({ id }) => id === "PSA.46.10")?.due).toBe(due);
    const missed = finishVerse(before, "PSA.46.10", true, first).progress;
    expect(missed.verses.find(({ id }) => id === "PSA.46.10")?.due).toBe(dayKey(on(7)));
  });
});

describe("Adding a few cards at once", () => {
  const groups = [[single("JHN.3.16")], psalm(1, 2), [single("ROM.5.8")]];

  it("keeps verses in a row on one card, and opens one card after the other", () => {
    const added = addCards(newProgress(), groups, first, "Your verses");
    expect(added.count).toBe(4);
    const { verses, queue, bundles } = added.progress;
    expect(verses.map(({ id }) => id)).toEqual(["JHN.3.16", "PSA.100.1-2", "ROM.5.8"]);
    expect(verses[1]).toMatchObject({ reference: "Psalm 100:1–2", ends: [7, 14], due: "" });
    expect(queue).toEqual(["PSA.100.1-2", "ROM.5.8"]);
    expect(nameIn(bundles[0]!, "PSA.100.1-2")).toBe("Psalm 100:1–2");
    expect(bundleLine(added.progress, verses[0]!, first)).toBe(
      "Day 1 of 3, then Psalm 100:1–2 opens",
    );
    let { progress } = added;
    for (const day of [0, 1, 4]) progress = sayAll(progress, day);
    expect(cards(progress, 5)).toEqual(["PSA.100.1-2"]);
  });
  it("adds only the rest when one of a few in a row is there already", () => {
    const had = addVerses(newProgress(), psalm(1), first).progress;
    const added = addCards(had, [psalm(1, 2), [single("ROM.5.8")]], first, "Your verses");
    expect(added.count).toBe(2);
    expect(added.progress.verses.map(({ id }) => id)).toEqual([
      "PSA.100.1",
      "PSA.100.2",
      "ROM.5.8",
    ]);
  });
});
