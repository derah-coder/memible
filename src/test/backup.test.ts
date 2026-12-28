import { describe, expect, it } from "vitest";
import { countVerses, mergeProgress, shouldAsk, waitingFor, type Backup } from "@/lib/backup";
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
  const learned = holding([verse("PSA.23.1", { said: 3 })]);

  it("asks once, after the first verse is learned", () => {
    expect(shouldAsk(on, holding([verse("PSA.23.1", { said: 2 })]))).toBe(false);
    expect(shouldAsk(on, learned)).toBe(true);
    expect(shouldAsk({ ...on, asked: true }, learned)).toBe(false);
    expect(shouldAsk({ ...on, email: "a@example.com" }, learned)).toBe(false);
    expect(shouldAsk({ ...on, ready: false }, learned)).toBe(false);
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
