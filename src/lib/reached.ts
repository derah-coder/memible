/** What Progress shows: only what was done, never what wasn't. */
import { versesIn } from "./bible";
import { dayKey, shiftDays } from "./days";
import type { Progress } from "./plan";
import { isByHeart } from "./schedule";
import type { Verse } from "./verses";

/** How long a verse stays away before it comes back. The ladder in schedule.ts, in fewer steps. */
export const STAIRS = ["New", "Days", "Weeks", "Months", "By heart"] as const;

/** The first step of the ladder that belongs to each stair. */
const FROM = [0, 2, 4];

export function stairOf(verse: Verse): number {
  return isByHeart(verse) ? STAIRS.length - 1 : FROM.filter((step) => verse.step >= step).length;
}

/** How many verses are on each stair. One that is also inside a passage counts once, where it is highest. */
export function onStairs(verses: Verse[]): number[] {
  const highest = new Map<string, number>();
  for (const verse of verses) {
    for (const id of versesIn(verse.id)) {
      highest.set(id, Math.max(stairOf(verse), highest.get(id) ?? 0));
    }
  }
  const all = [...highest.values()];
  return STAIRS.map((_, stair) => all.filter((one) => one === stair).length);
}

type WordsByDay = Progress["wordsByDay"];

/** Every word ever said. */
export function allWords(wordsByDay: WordsByDay): number {
  return Object.values(wordsByDay).reduce((sum, words) => sum + words, 0);
}

/** The words said on each of the last seven days, today last. */
export function lastDays(wordsByDay: WordsByDay, today: Date): { day: string; words: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = dayKey(shiftDays(today, i - 6));
    return { day, words: wordsByDay[day] ?? 0 };
  });
}
