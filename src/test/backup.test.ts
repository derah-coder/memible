import { describe, expect, it } from "vitest";
import {
  askedNow,
  countVerses,
  joinProgress,
  mergeProgress,
  shouldAsk,
  waitingFor,
  type Backup,
} from "@/lib/backup";
import { parseDay } from "@/lib/days";
import { newProgress, type Progress } from "@/lib/plan";
import type { Verse } from "@/lib/verses";

const verse = (id: string, more: Partial<Verse> = {}): Verse => ({
  id,
  reference: id,
  text: "words",
  version: "BSB",
  said: 1,
  step: 0,
  lastSaid: "2026-12-01",
  due: "2026-12-02",
  ...more,
});
const holding = (verses: Verse[], more: Partial<Progress> = {}): Progress => ({
  ...newProgress(verses),
  ...more,
});
const ids = (progress: Progress) => progress.verses.map(({ id }) => id).sort();

describe("two phones become one", () => {
  it("keeps every verse, and the one said last", () => {
    const mine = holding([
      verse("PSA.23.1", { said: 5, lastSaid: "2026-12-20" }),
      verse("JHN.3.16", { said: 2, lastSaid: "2026-12-10" }),
    ]);
    const theirs = holding([
      verse("PSA.23.1", { said: 4, lastSaid: "2026-12-15" }),
      verse("JHN.3.16", { said: 3, lastSaid: "2026-12-21" }),
      verse("ROM.12.12"),
    ]);
    const both = mergeProgress(mine, theirs);
    expect(ids(both)).toEqual(["JHN.3.16", "PSA.23.1", "ROM.12.12"]);
    expect(both.verses.find(({ id }) => id === "PSA.23.1")?.said).toBe(5);
    expect(both.verses.find(({ id }) => id === "JHN.3.16")?.said).toBe(3);
  });

  it("keeps a verse known by heart when it was started again on a new phone", () => {
    const old = verse("PSA.23.1", { said: 9, step: 7, lastSaid: "2026-06-01", due: "2027-06-01" });
    const again = verse("PSA.23.1", { said: 3, step: 1, lastSaid: "2026-12-20" });
    for (const both of [
      mergeProgress(holding([again]), holding([old])),
      mergeProgress(holding([old]), holding([again])),
    ]) {
      expect(both.verses[0]).toMatchObject({ said: 9, step: 7, due: "2027-06-01" });
    }
  });

  it("comes out the same whichever phone goes first", () => {
    const a = holding([verse("PSA.23.1", { said: 2 }), verse("JHN.3.16")]);
    const b = holding([verse("PSA.23.1", { said: 3 }), verse("ROM.12.12")]);
    const said = (progress: Progress) =>
      Object.fromEntries(progress.verses.map(({ id, said }) => [id, said]));
    expect(said(mergeProgress(a, b))).toEqual(said(mergeProgress(b, a)));
  });

  it("lets a joined passage take the place of its single verses", () => {
    const mine = holding([verse("PSA.100.1-3", { said: 1 })]);
    const theirs = holding([verse("PSA.100.1"), verse("PSA.100.2"), verse("PSA.23.1")], {
      bundles: [{ id: "b", name: "Psalm 100", mixed: false, verseIds: ["PSA.100.1", "PSA.100.2"] }],
    });
    const both = mergeProgress(mine, theirs);
    expect(ids(both)).toEqual(["PSA.100.1-3", "PSA.23.1"]);
    expect(both.bundles).toEqual([]);
  });

  it("lets a longer passage take the place of a shorter one, and counts no verse twice", () => {
    const short = verse("MAT.7.7-8", { said: 3 });
    const both = mergeProgress(holding([short]), holding([verse("MAT.7.7-10", { said: 1 })]));
    expect(ids(both)).toEqual(["MAT.7.7-10"]);
    expect(both.removed).toEqual([short]);
    expect(countVerses(holding([verse("MAT.7.5-8"), verse("MAT.7.7-10")]))).toBe(6);
  });

  it("remembers where the verses of a passage end when only one phone knows", () => {
    const old = verse("MAT.7.7-8", { said: 5 });
    const both = mergeProgress(holding([old]), holding([{ ...old, said: 1, ends: [4, 9] }]));
    expect(both.verses).toEqual([{ ...old, ends: [4, 9] }]);
  });

  it("holds on to starting over, but not against a phone or an email that is new to it", () => {
    const at = parseDay("2026-12-28").getTime();
    const before = verse("PSA.23.1", { said: 9, lastSaid: "2026-12-27" });
    const after = verse("PSA.23.2", { said: 9, lastSaid: "2026-12-29" });
    const other = holding([before, after], { wordsByDay: { "2026-12-27": 20, "2026-12-29": 5 } });
    const blank = holding([], { startedOver: at });
    for (const both of [mergeProgress(blank, other), mergeProgress(other, blank)]) {
      expect(ids(both)).toEqual(["PSA.23.2"]);
      expect(both).toMatchObject({ wordsByDay: { "2026-12-29": 5 }, startedOver: at });
      expect(both.removed).toEqual([]);
    }
    for (const both of [joinProgress(blank, other), joinProgress(other, blank)])
      expect(ids(both)).toHaveLength(2);
  });

  it("keeps a verse in one bundle and drops it from the queue once it opened", () => {
    const waiting = { said: 0, step: -1, lastSaid: "", due: "" };
    const bundle = { name: "Psalm 1", mixed: false, verseIds: ["PSA.1.1", "PSA.1.2"] };
    const mine = holding([verse("PSA.1.1"), verse("PSA.1.2")], {
      bundles: [{ id: "a", ...bundle }],
    });
    const theirs = holding([verse("PSA.1.1"), verse("PSA.1.2", waiting)], {
      queue: ["PSA.1.2"],
      bundles: [{ id: "b", ...bundle }],
    });
    const both = mergeProgress(mine, theirs);
    expect(both.queue).toEqual([]);
    expect(both.bundles.map(({ id }) => id)).toEqual(["a"]);
  });

  it("doesn't count one day's words twice", () => {
    const mine = holding([], { wordsByDay: { "2026-12-20": 40, "2026-12-21": 10 } });
    const theirs = holding([], { wordsByDay: { "2026-12-20": 40, "2026-12-19": 5 } });
    expect(mergeProgress(mine, theirs).wordsByDay).toEqual({
      "2026-12-19": 5,
      "2026-12-20": 40,
      "2026-12-21": 10,
    });
  });
});

describe("when backup speaks up", () => {
  const on: Backup = { copy: 0, unsaved: false, ready: true };
  const today = parseDay("2026-12-28");
  const tomorrow = parseDay("2026-12-29");

  it("asks after the first verse, and once more on a later day", () => {
    expect(shouldAsk(on, today)).toBe(true);
    const once = { ...on, ...askedNow(on, today) };
    expect(shouldAsk(once, today)).toBe(false);
    expect(shouldAsk(once, tomorrow)).toBe(true);
    const twice = { ...once, ...askedNow(once, tomorrow) };
    expect(shouldAsk(twice, parseDay("2027-02-01"))).toBe(false);
  });

  it("asks someone an older version already asked one more time", () => {
    const old = { ...on, asked: true };
    expect(shouldAsk(old, today)).toBe(true);
    expect(shouldAsk({ ...old, ...askedNow(old, today) }, tomorrow)).toBe(false);
  });

  it("never asks when backup is on, or not set up", () => {
    expect(shouldAsk({ ...on, email: "a@example.com" }, today)).toBe(false);
    expect(shouldAsk({ ...on, ready: false }, today)).toBe(false);
  });

  it("forgets a code after an hour", () => {
    const sent = { ...on, sent: { to: "a@example.com", at: 0 } };
    expect(waitingFor(sent, 59 * 60 * 1000)).toBe("a@example.com");
    expect(waitingFor(sent, 61 * 60 * 1000)).toBeUndefined();
  });

  it("counts the verses inside a passage", () => {
    expect(countVerses(holding([verse("PSA.100.1-5"), verse("PSA.23.1")]))).toBe(6);
  });
});
