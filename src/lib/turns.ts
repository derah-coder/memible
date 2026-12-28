/**
 * Going through a verse many times in a day: nearly all of them in a row, then once more after all
 * the others. lib/goes.ts decides how many there are and what each one looks like.
 */
import { dayKey } from "./days";
import { goesFor, stageOf } from "./goes";
import { isWaiting, levels, type Level } from "./schedule";
import type { Size, Turns, Verse } from "./verses";

/** After this many goes that went wrong it is left for another day. */
const spare = (of: number) => Math.max(2, Math.ceil(of / 4));
/** Cards in an extra round, and the most verses it goes through. */
const ROUND = 10;
const ROUND_VERSES = 5;

/** What has been said of a verse today. */
export function turnsOn(verse: Verse, today: Date): Turns | undefined {
  return verse.turns?.day === dayKey(today) ? verse.turns : undefined;
}

/** How many goes a day of this verse has. */
export function goalFor(verse: Verse, size: Size = "full"): number {
  return goesFor(verse, stageOf(verse), size).length;
}

/** Still being gone through, so it stays in front. The last time comes after the others. */
function isInARow(turns: Turns): boolean {
  return turns.right < turns.of - 1;
}

/** How many more times it should be said today. */
export function turnsLeft(verse: Verse, today: Date, size?: Size): number {
  const turns = turnsOn(verse, today);
  if (!turns) return !isWaiting(verse) && verse.due <= dayKey(today) ? goalFor(verse, size) : 0;
  return turns.done >= turns.of + spare(turns.of) ? 0 : Math.max(0, turns.of - turns.right);
}

/** "Once more today", for a verse that is part way. */
export function leftLabel(left: number): string {
  return left === 1 ? "Once more today" : `${left} more today`;
}

type Said = { missed: boolean; level: Level; suggested: Level; part: [from: number, to: number] };

/** Counts one more time. `last` is its place among everything said today. */
export function takeTurn(
  verse: Verse,
  said: Said,
  today: Date,
  last: number,
  size: Size = "full",
): Turns {
  const day = dayKey(today);
  // Said ahead of time it asks for nothing more. A new one started early is learned like any other.
  const isNew = verse.lastSaid === "" && !verse.old;
  const of = verse.due <= day || isNew ? goalFor(verse, size) : 0;
  const stage = stageOf(verse);
  const earlier = turnsOn(verse, today);
  const before = earlier ?? { day, of, stage, size, done: 0, right: 0 };
  // Choosing more help also counts as missed, but then the words themselves went well.
  const slipped = said.missed && levels.indexOf(said.level) >= levels.indexOf(said.suggested);
  const isEased = said.missed && !slipped;
  return {
    ...before,
    done: before.done + 1,
    right: before.right + (said.missed ? 0 : 1),
    level: said.level,
    part: said.part,
    slipped,
    ...(isEased ? { eased: (earlier?.eased ?? 0) + 1 } : {}),
    last,
  };
}

/** How many cards have been said today, every time counted. */
export function saidToday(verses: Verse[], today: Date): number {
  return verses.reduce((most, verse) => Math.max(most, turnsOn(verse, today)?.last ?? 0), 0);
}

/**
 * The order of today's cards. The verse being gone through comes first, then the ones not said
 * yet in the order of `due`, then each of the others one last time.
 */
export function inTurn(due: Verse[], verses: Verse[], today: Date): Verse[] {
  const again = verses
    .flatMap((verse) => {
      const turns = turnsOn(verse, today);
      return turns && turnsLeft(verse, today) > 0 ? [{ verse, turns }] : [];
    })
    .sort((a, b) => a.turns.last - b.turns.last);
  const verseOf = ({ verse }: { verse: Verse }) => verse;
  return [
    ...again
      .filter(({ turns }) => isInARow(turns))
      .reverse()
      .map(verseOf),
    ...due.filter((verse) => !turnsOn(verse, today)),
    ...again.filter(({ turns }) => !isInARow(turns)).map(verseOf),
  ];
}

/** Cards for "Keep going": what slipped today, then the ones said least, then the next due. */
export function moreCards(verses: Verse[], today: Date): string[] {
  const rank = (verse: Verse) => turnsOn(verse, today) ?? { slipped: false, done: 0 };
  const ids = verses
    // A new verse that hasn't been started keeps its own day.
    .filter((verse) => !isWaiting(verse) && (verse.lastSaid !== "" || verse.old))
    .sort(
      (a, b) =>
        Number(rank(b).slipped) - Number(rank(a).slipped) ||
        rank(a).done - rank(b).done ||
        a.due.localeCompare(b.due),
    )
    .slice(0, ROUND_VERSES)
    .map(({ id }) => id);
  // Someone with two verses still gets a whole round, each time in another way.
  return ids.length > 0 ? Array.from({ length: ROUND }, (_, i) => ids[i % ids.length] ?? "") : [];
}

/** Cards said today beyond the ones that were asked for. */
export function extraTurns(verses: Verse[], today: Date): number {
  return verses.reduce((sum, verse) => {
    const turns = turnsOn(verse, today);
    if (!turns) return sum;
    return sum + (turns.of === 0 ? turns.done : Math.max(0, turns.right - turns.of));
  }, 0);
}
