import { describe, expect, it } from "vitest";
import { countVerses } from "@/lib/backup";
import { allWords, lastDays, onStairs, stairOf } from "@/lib/reached";
import { demoVerses, type Verse } from "@/lib/verses";

const today = new Date(2027, 0, 4, 9);
const demo = demoVerses(today);
const at = (step: number, id = `PSA.1.${step + 2}`) => ({ ...demo[0], id, step }) as Verse;

describe("Progress", () => {
  it("puts a verse on a higher stair the longer it stays away", () => {
    expect([-1, 0, 1, 2, 3, 4, 5, 6, 7].map((step) => stairOf(at(step)))).toEqual([
      0, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
  });

  it("counts every verse of a passage, and none of them twice", () => {
    const verses = [at(1, "MAT.7.7-10"), at(6, "MAT.7.8"), at(-1, "JHN.11.35")];
    expect(onStairs(verses)).toEqual([1, 3, 0, 0, 1]);
    for (const list of [verses, demo, []]) {
      expect(onStairs(list).reduce((sum, count) => sum + count, 0)).toBe(
        countVerses({ verses: list }),
      );
    }
  });

  it("shows seven days up to today, and adds up all of them", () => {
    const words = { "2026-12-28": 99, "2026-12-29": 5, "2027-01-04": 12 };
    const days = lastDays(words, today);
    expect(days.map((one) => one.words)).toEqual([5, 0, 0, 0, 0, 0, 12]);
    expect(days.at(-1)?.day).toBe("2027-01-04");
    expect(allWords(words)).toBe(116);
    expect(allWords({})).toBe(0);
  });
});
