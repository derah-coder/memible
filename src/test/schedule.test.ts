import { describe, expect, it } from "vitest";
import { dateLabel, dueVerses, nextReview, suggestedLevel } from "../lib/schedule";
import { dayKey, parseDay, shiftDays, starterVerses } from "../lib/verses";
import { loadProgress, saveProgress } from "../lib/progress";
const today = parseDay("2026-12-28");
const verse = starterVerses(today)[0]!;
describe("Come-back rules", () => {
  it("moves correct verses up each specified step and repeats annually", () => {
    const expected = [
      "2026-12-31",
      "2027-01-04",
      "2027-01-18",
      "2027-02-28",
      "2027-06-28",
      "2027-12-28",
      "2027-12-28",
      "2027-12-28",
    ];
    expected.forEach((date, step) =>
      expect(nextReview({ ...verse, step }, false, today).due).toBe(date),
    );
  });
  it("moves missed verses down one step with a one-day floor", () => {
    const expected = [
      "2026-12-29",
      "2026-12-29",
      "2026-12-31",
      "2027-01-04",
      "2027-01-18",
      "2027-02-28",
      "2027-06-28",
      "2027-12-28",
    ];
    expected.forEach((date, step) =>
      expect(nextReview({ ...verse, step }, true, today).due).toBe(date),
    );
  });
  it("keeps calendar months valid at month end", () =>
    expect(nextReview({ ...verse, step: 3 }, false, parseDay("2026-12-31")).due).toBe(
      "2027-02-28",
    ));
  it("suggests Read, Gaps, Letters, and Memory from the number of times said", () => {
    expect([0, 1, 2, 3, 4, 5].map(suggestedLevel)).toEqual([
      "Read",
      "Gaps",
      "Gaps",
      "Letters",
      "Memory",
      "Memory",
    ]);
  });
  it("retains overdue verses and orders the oldest last-said first", () => {
    const seeds = starterVerses(today);
    expect(dueVerses(seeds, today).map((v) => v.id)).toEqual(["ps119", "ps23", "phil4", "rom12"]);
    expect(dueVerses(seeds, shiftDays(today, 3))).toHaveLength(5);
  });
  it("formats tomorrow, weekdays within a week, and later month dates", () => {
    expect(dateLabel("2026-12-29", today)).toBe("tomorrow");
    expect(dateLabel("2026-12-31", today)).toBe("Thursday");
    expect(dateLabel("2027-01-04", today)).toBe("January 4");
  });
  it("persists device progress without reseeding on simulated future days", () => {
    localStorage.clear();
    const data = loadProgress(today);
    data.verses[0] = {
      ...verse,
      ...nextReview(verse, false, today),
      said: 6,
      lastSaid: dayKey(today),
    };
    data.wordsByDay[dayKey(today)] = 16;
    expect(saveProgress(data)).toBe(true);
    expect(loadProgress(shiftDays(today, 3))).toEqual(data);
  });
  it("keeps ?days= testing away from the real progress", () => {
    localStorage.clear();
    const real = loadProgress(today);
    saveProgress(real);
    const test = loadProgress(today, true);
    test.verses[0] = { ...test.verses[0]!, said: 99 };
    saveProgress(test, true);
    expect(loadProgress(today, true).verses[0]!.said).toBe(99);
    expect(loadProgress(today)).toEqual(real);
    expect(loadProgress(today, true)).toEqual(real);
  });
});
