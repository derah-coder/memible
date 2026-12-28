/**
 * Saying a verse more than once in a day. It comes back later in the same sitting, with less
 * help each time, until it has been said right a few times.
 */
import { dayKey } from "./days";
import { easier, isLearning, isWaiting, levels, type Level } from "./schedule";
import type { Turns, Verse } from "./verses";

/** Times a verse is said right in a day: more while it is still being learned. */
const LEARNING = 3;
const KNOWN = 2;
/** After this many tries that went wrong it is left for another day. */
const SPARE = 2;
/** Other cards before a new or missed verse returns. The rest wait until all have been said. */
const BETWEEN = 2;
/** Cards in an extra round. */
const ROUND = 5;

/** What has been said of a verse today. */
export function turnsOn(verse: Verse, today: Date): Turns | undefined {
  return verse.turns?.day === dayKey(today) ? verse.turns : undefined;
}

function goalFor(verse: Verse): number {
  return isLearning(verse) || isWaiting(verse) ? LEARNING : KNOWN;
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

/** One level less help. */
function harder(level: Level): Level {
  return levels[levels.indexOf(level) + 1] ?? "Memory";
}

/** The help for the next time today: less each time, and more again after a slip. */
export function nextLevel({ level, slipped }: Turns): Level {
  return slipped ? easier(level) : harder(level);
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
 * The order they come back in. `due` is the order of the ones not said yet. New and missed
 * verses return after two others, the rest once everything has been said.
 */
export function inTurn(due: Verse[], verses: Verse[], today: Date): Verse[] {
  const now = saidToday(verses, today);
  const again = verses
    .flatMap((verse) => {
      const turns = turnsOn(verse, today);
      return turns && turnsLeft(verse, today) > 0 ? [{ verse, turns }] : [];
    })
    .sort((a, b) => a.turns.last - b.turns.last);
  const soon = again.filter(
    ({ turns }) => (turns.of === LEARNING || turns.slipped) && now - turns.last >= BETWEEN,
  );
  const fresh = due.filter((verse) => !turnsOn(verse, today));
  return [
    ...soon.map(({ verse }) => verse),
    ...fresh,
    ...again.filter((one) => !soon.includes(one)).map(({ verse }) => verse),
  ];
}

/** Cards for "Keep going": what slipped today, then the ones said least, then the next due. */
export function moreCards(verses: Verse[], today: Date): string[] {
  const rank = (verse: Verse) => turnsOn(verse, today) ?? { slipped: false, done: 0 };
  return (
    verses
      // A new verse that hasn't been started keeps its own day.
      .filter((verse) => !isWaiting(verse) && (verse.lastSaid !== "" || verse.old))
      .sort(
        (a, b) =>
          Number(rank(b).slipped) - Number(rank(a).slipped) ||
          rank(a).done - rank(b).done ||
          a.due.localeCompare(b.due),
      )
      .slice(0, ROUND)
      .map(({ id }) => id)
  );
}

/** Cards said today beyond the ones that were asked for. */
export function extraTurns(verses: Verse[], today: Date): number {
  return verses.reduce((sum, verse) => {
    const turns = turnsOn(verse, today);
    if (!turns) return sum;
    return sum + (turns.of === 0 ? turns.done : Math.max(0, turns.right - turns.of));
  }, 0);
}
