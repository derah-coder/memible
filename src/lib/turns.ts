/**
 * Going through a verse more than once in a day: a few goes in a row, then once more after all
 * the others. lib/exercises.ts decides what each go looks like.
 */
import { dayKey } from "./days";
import { GOES } from "./exercises";
import { isLearning, isWaiting, levels, type Level } from "./schedule";
import type { Turns, Verse } from "./verses";
import { wordsOf } from "./words";

/** After this many goes that went wrong it is left for another day. */
const SPARE = 2;
/** Cards in an extra round. */
const ROUND = 5;
/** A passage this long takes a minute to say, so two goes are plenty. */
const LONG = 40;

/** What has been said of a verse today. */
export function turnsOn(verse: Verse, today: Date): Turns | undefined {
  return verse.turns?.day === dayKey(today) ? verse.turns : undefined;
}

function goalFor(verse: Verse): number {
  if (isLearning(verse) || (isWaiting(verse) && !verse.old))
    return verse.said === 0 ? GOES.new : GOES.learning;
  return wordsOf(verse.text).length > LONG ? GOES.long : GOES.known;
}

/** Still being gone through, so it stays in front. The last time comes after the others. */
function isInARow(turns: Turns): boolean {
  return turns.right < (turns.of === GOES.long ? turns.of : turns.of - 1);
}

/** How many more times it should be said today. */
export function turnsLeft(verse: Verse, today: Date): number {
  const turns = turnsOn(verse, today);
  if (!turns) return !isWaiting(verse) && verse.due <= dayKey(today) ? goalFor(verse) : 0;
  return turns.done >= turns.of + SPARE ? 0 : Math.max(0, turns.of - turns.right);
}

/** "Once more today", for a verse that is part way. */
export function leftLabel(left: number): string {
  return left === 1 ? "Once more today" : `${left} more today`;
}

type Said = { missed: boolean; level: Level; suggested: Level };

/** Counts one more time. `last` is its place among everything said today. */
export function takeTurn(verse: Verse, said: Said, today: Date, last: number): Turns {
  const day = dayKey(today);
  // Said ahead of time, once is enough. A new one that is started early is learned like any other.
  const isNew = verse.lastSaid === "" && !verse.old;
  const of = verse.due <= day || isNew ? goalFor(verse) : 0;
  const before = turnsOn(verse, today) ?? { day, of, done: 0, right: 0 };
  return {
    ...before,
    done: before.done + 1,
    right: before.right + (said.missed ? 0 : 1),
    level: said.level,
    // Choosing more help also counts as missed, but then the words themselves went well.
    slipped: said.missed && levels.indexOf(said.level) >= levels.indexOf(said.suggested),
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
    .slice(0, ROUND)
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
