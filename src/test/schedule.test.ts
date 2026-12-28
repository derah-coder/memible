import { describe, expect, it } from "vitest";
import { agoLabel, backLabel, dateLabel, parseDay, shiftDays } from "../lib/days";
import { dueVerses, nextReview, suggestedLevel } from "../lib/schedule";
import { demoVerses } from "../lib/verses";

const today = parseDay("2026-12-28");

describe("When a verse comes back", () => {
  it("waits longer each time it is known, up to once a year", () => {
    const expected = [
      "2026-12-29", // first time
      "2026-12-31",
      "2027-01-04",
      "2027-01-18",
      "2027-02-28",
      "2027-06-28",
      "2027-12-28",
      "2027-12-28",
      "2027-12-28",
    ];
    expected.forEach((date, i) => expect(nextReview({ step: i - 1 }, false, today).due).toBe(date));
  });
  it("goes one step down when missed, or back to three weeks once it was known for months", () => {
    const expected = [
      "2026-12-29",
      "2026-12-29",
      "2026-12-31",
      "2027-01-04",
      "2027-01-18",
      "2027-01-18",
      "2027-01-18",
      "2027-01-18",
    ];
    expected.forEach((date, step) => expect(nextReview({ step }, true, today).due).toBe(date));
  });
  it("keeps months valid when the next one is shorter", () =>
    expect(nextReview({ step: 3 }, false, parseDay("2026-12-31")).due).toBe("2027-02-28"));
  it("suggests less help the more often it was said", () => {
    expect([0, 1, 2, 3, 4, 5].map(suggestedLevel)).toEqual([
      "Read",
      "Gaps",
      "Gaps",
      "Letters",
      "Memory",
      "Memory",
    ]);
  });
  it("keeps overdue verses and puts the longest unsaid first", () => {
    const verses = demoVerses(today);
    expect(dueVerses(verses, today).map((verse) => verse.id)).toEqual([
      "PSA.119.11",
      "PSA.23.1",
      "PHP.4.6",
      "ROM.12.12",
    ]);
    expect(dueVerses(verses, shiftDays(today, 3))).toHaveLength(5);
  });
});

describe("Dates in words", () => {
  it("names tomorrow, days this week, and later dates", () => {
    expect(dateLabel("2026-12-29", today)).toBe("tomorrow");
    expect(dateLabel("2026-12-31", today)).toBe("Thursday");
    expect(dateLabel("2027-01-04", today)).toBe("January 4");
    expect(backLabel("2026-12-29", today)).toBe("Back tomorrow");
    expect(backLabel("2026-12-31", today)).toBe("Back on Thursday");
  });
  it("says how long ago", () => {
    expect([0, 1, 5, 7, 21, 30, 61].map((n) => agoLabel(dayOf(n), today))).toEqual([
      "Today",
      "Yesterday",
      "5 days ago",
      "1 week ago",
      "3 weeks ago",
      "1 month ago",
      "2 months ago",
    ]);
  });
});

function dayOf(ago: number): string {
  return shiftDays(today, -ago).toISOString().slice(0, 10);
}
