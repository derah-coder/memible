import { beforeEach, describe, expect, it } from "vitest";
import { parseDay, shiftDays } from "../lib/days";
import { newProgress } from "../lib/plan";
import { loadProgress, saveProgress } from "../lib/progress";
import { demoVerses } from "../lib/verses";

const today = parseDay("2026-12-28");
const mine = { ...newProgress(demoVerses(today).slice(0, 2)), wordsByDay: { "2026-12-28": 15 } };

beforeEach(() => localStorage.clear());

describe("Saved progress", () => {
  it("starts empty and keeps what was saved", () => {
    expect(loadProgress(today).verses).toEqual([]);
    expect(saveProgress(mine, today)).toBe(true);
    expect(loadProgress(shiftDays(today, 3))).toEqual(mine);
  });
  it("starts empty instead of breaking when the saved data is damaged", () => {
    localStorage.setItem("memible.progress.v2", "{oops");
    expect(loadProgress(today).verses).toEqual([]);
    localStorage.setItem("memible.progress.v2", '{"version":2,"verses":"no"}');
    expect(loadProgress(today).verses).toEqual([]);
  });
  it("keeps testing away from the real progress", () => {
    saveProgress(mine, today);
    for (const testing of ["copy", "demo", "fresh"] as const) {
      saveProgress(newProgress(), today, testing);
      expect(loadProgress(today, testing).verses).toEqual([]);
      expect(loadProgress(today)).toEqual(mine);
    }
  });
  it("starts a test over when going back to an earlier day", () => {
    const later = shiftDays(today, 40);
    saveProgress(newProgress(), later, "demo");
    expect(loadProgress(later, "demo", today).verses).toEqual([]);
    expect(loadProgress(today, "demo").verses).toHaveLength(8);
  });
});

describe("Progress from the first version", () => {
  const old = [
    { id: "ps23", reference: "Psalm 23:1", text: "The LORD…", said: 5, step: 4 },
    { id: "john15", reference: "John 15:5", text: "I am…", said: 2, step: 1 },
  ].map((verse) => ({ ...verse, lastSaid: "2026-12-27", due: "2027-02-27" }));

  it("is kept when something was practised", () => {
    const saved = { verses: old, wordsByDay: { "2026-12-27": 9 } };
    localStorage.setItem("memible.progress.v1", JSON.stringify(saved));
    const progress = loadProgress(today);
    expect(progress.verses.map(({ id, said }) => [id, said])).toEqual([
      ["PSA.23.1", 5],
      ["JHN.15.5", 2],
    ]);
    expect(progress.wordsByDay).toEqual({ "2026-12-27": 9 });
  });
  it("is dropped when it was only the examples", () => {
    localStorage.setItem("memible.progress.v1", JSON.stringify({ verses: old, wordsByDay: {} }));
    expect(loadProgress(today).verses).toEqual([]);
  });
});
