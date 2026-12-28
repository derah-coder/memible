import { dayKey, shiftDays, shiftMonths } from "./days";
import type { Verse } from "./verses";

export const levels = ["Read", "Gaps", "Letters", "Memory"] as const;
export type Level = (typeof levels)[number];

/** Steps 0 to 3 are days. Then 2 months, 6 months, and once a year from step 6. */
const DAYS = [1, 3, 7, 21];
export const BY_HEART = 6;
const LAST_STEP = 7;
/** A verse missed at its 6-month check or later comes back in 3 weeks. */
const RELEARN = 3;
/** Different days a verse is said before it counts as learned. */
export const LEARNED = 3;

export type Review = { step: number; due: string };

export function comeBack(step: number, today: Date): Review {
  const days = DAYS[step];
  const date =
    days !== undefined
      ? shiftDays(today, days)
      : shiftMonths(today, step === 4 ? 2 : step === 5 ? 6 : 12);
  return { step, due: dayKey(date) };
}

/** Where a verse goes after it was said on a day it was due. */
export function nextReview(verse: Pick<Verse, "step">, missed: boolean, today: Date): Review {
  if (!missed) return comeBack(Math.min(LAST_STEP, verse.step + 1), today);
  return comeBack(verse.step >= BY_HEART - 1 ? RELEARN : Math.max(0, verse.step - 1), today);
}

export function suggestedLevel(said: number): Level {
  return said === 0 ? "Read" : said <= 2 ? "Gaps" : said === 3 ? "Letters" : "Memory";
}

/** One level more help. */
export function easier(level: Level): Level {
  return levels[Math.max(0, levels.indexOf(level) - 1)] ?? "Read";
}

export function isWaiting(verse: Verse): boolean {
  return verse.due === "";
}

/** Being learned for the first time. Only one bundle verse is at a time. */
export function isLearning(verse: Verse): boolean {
  return !isWaiting(verse) && !verse.old && verse.said < LEARNED;
}

export function isByHeart(verse: Verse): boolean {
  return verse.step >= BY_HEART;
}

/** Today's cards: the longest unsaid first, new ones last. */
export function dueVerses(verses: Verse[], today: Date): Verse[] {
  const todayKey = dayKey(today);
  return verses
    .filter((verse) => !isWaiting(verse) && verse.due <= todayKey)
    .sort((a, b) => (a.lastSaid || "9999").localeCompare(b.lastSaid || "9999"));
}

/** Everything else, soonest first. */
export function comingVerses(verses: Verse[], today: Date): Verse[] {
  const todayKey = dayKey(today);
  return verses.filter((verse) => verse.due > todayKey).sort((a, b) => a.due.localeCompare(b.due));
}
