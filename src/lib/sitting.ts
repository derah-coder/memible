/** Which card comes next, and how far along a sitting is. */
import { daysBetween } from "./days";
import type { Exercise } from "./exercises";
import { exerciseFor, finishVerse, todaysCards, type Progress } from "./plan";
import { BY_HEART, isWaiting, type Level } from "./schedule";
import { moreCards, turnsLeft, turnsOn } from "./turns";
import type { Verse } from "./verses";

export type Sitting = {
  /** Today's cards, an extra round after them, or only the one verse. */
  kind: "today" | "more" | "one";
  /** The verse being said. */
  id: string;
  /** Goes up with every card, so the same verse twice in a row still starts afresh. */
  turn: number;
  /** The help picked on home, for the first card only. */
  level?: Level;
  /** What is left of an extra round, and the ones already brought back in it. */
  rest: string[];
  again: string[];
  /** Said right so far. It never goes down, so the bar at the top never does either. */
  right: number;
  /** The day it started. It stays that day past midnight. */
  day: Date;
};

export function startSitting(
  kind: Sitting["kind"],
  id: string,
  progress: Progress,
  day: Date,
  level?: Level,
): Sitting {
  const mine =
    kind === "one" ? progress.verses.filter((verse) => verse.id === id) : progress.verses;
  const right = kind === "more" ? 0 : rightToday(mine, day);
  return { kind, id, turn: 0, rest: [], again: [], right, day, ...(level ? { level } : {}) };
}

/** Before this hour a sitting from the evening before still belongs to that evening. */
const MORNING = 3;

/** Whether the day it started is over, as when the app was left open all night. */
export function isOver(sitting: Sitting, today: Date, hour = new Date().getHours()): boolean {
  const nights = daysBetween(today, sitting.day);
  return nights > 1 || (nights === 1 && hour >= MORNING);
}

/** Another few cards, after today's are done. */
export function startMore(progress: Progress, today: Date): Sitting | undefined {
  const [id, ...rest] = moreCards(progress.verses, today);
  return id === undefined ? undefined : { ...startSitting("more", id, progress, today), rest };
}

export type After = {
  progress: Progress;
  joined?: Verse;
  /** The next card, or nothing when the sitting is over. */
  next?: Sitting;
};

/** Saves how a card went and picks the next one. */
export function finishCard(
  progress: Progress,
  sitting: Sitting,
  missed: boolean,
  level: Level,
  aloud = true,
): After {
  const today = sitting.day;
  const finished = finishVerse(progress, sitting.id, missed, today, level, aloud);
  const next = nextCard(finished.progress, sitting, missed);
  return { ...finished, ...(next ? { next } : {}) };
}

/**
 * How things were before a card, for changing the answer. Something else may have been saved
 * since, such as verses from another phone, and that stays.
 */
export function undoCard(now: Progress, before: Progress, after: Progress, id: string) {
  if (now === after) return before;
  const was = before.verses.find((verse) => verse.id === id);
  if (!was || !now.verses.some((verse) => verse.id === id)) return undefined;
  return { ...now, verses: now.verses.map((verse) => (verse.id === id ? was : verse)) };
}

function nextCard(progress: Progress, now: Sitting, missed: boolean): Sitting | undefined {
  const { level: _level, ...before } = now;
  const sitting = { ...before, right: before.right + (missed ? 0 : 1) };
  const turn = sitting.turn + 1;
  if (sitting.kind === "one") {
    const verse = progress.verses.find(({ id }) => id === sitting.id);
    return verse && turnsLeft(verse, sitting.day) > 0 ? { ...sitting, turn } : undefined;
  }
  if (sitting.kind === "today") {
    const id = todaysCards(progress, sitting.day)[0]?.id;
    return id === undefined ? undefined : { ...sitting, id, turn };
  }
  const { id } = sitting;
  // A missed one comes back at the end of the round, once.
  const returns = missed && !sitting.again.includes(id);
  const [next, ...rest] = [...sitting.rest, ...(returns ? [id] : [])].filter((one) =>
    progress.verses.some((verse) => verse.id === one),
  );
  if (next === undefined) return undefined;
  return {
    ...sitting,
    id: next,
    turn,
    rest,
    again: returns ? [...sitting.again, id] : sitting.again,
  };
}

export type Outcome = {
  /** It returns before this sitting is over. */
  again: boolean;
  /** How many more times it is to be said today, whatever the sitting. */
  today: number;
  /** It is the very next card, practised this way. */
  now: Exercise | undefined;
  /** The day it comes back. */
  due: string;
  byHeart: boolean;
  /** Cards still to say. */
  left: number;
};

/** What happens if the card ends this way. Nothing is saved. */
export function outcomeOf(
  progress: Progress,
  sitting: Sitting,
  missed: boolean,
  level: Level,
): Outcome {
  const today = sitting.day;
  const after = finishCard(progress, sitting, missed, level);
  const { next } = after;
  const verse = after.progress.verses.find(({ id }) => id === sitting.id);
  const again =
    verse !== undefined &&
    next !== undefined &&
    (next.kind === "more"
      ? [next.id, ...next.rest].includes(verse.id)
      : turnsLeft(verse, today) > 0);
  return {
    again,
    today: verse ? turnsLeft(verse, today) : 0,
    now: again && next.id === verse.id ? exerciseFor(after.progress, verse, today) : undefined,
    due: (verse ?? after.joined)?.due ?? "",
    byHeart: verse !== undefined && verse.step >= BY_HEART,
    left: next ? cardsLeft(after.progress, next) : 0,
  };
}

/** Cards still to say, with the one on screen. */
export function cardsLeft(progress: Progress, sitting: Sitting): number {
  const today = sitting.day;
  if (sitting.kind === "more") return sitting.rest.length + 1;
  const isOne = sitting.kind === "one";
  return progress.verses.reduce((sum, verse) => {
    if (isOne && verse.id !== sitting.id) return sum;
    if (verse.id !== sitting.id) return sum + turnsLeft(verse, today);
    // A new one started early isn't due yet, so its goal is counted as if it were.
    const isNew = verse.lastSaid === "" && (!verse.old || isWaiting(verse));
    const early = isNew ? { ...verse, due: "0" } : verse;
    return sum + Math.max(1, turnsLeft(early, today));
  }, 0);
}

/** Cards said right earlier today, for picking up where it was left. */
function rightToday(verses: Verse[], today: Date): number {
  return verses.reduce((sum, verse) => {
    const turns = turnsOn(verse, today);
    return sum + (turns ? Math.min(turns.right, turns.of) : 0);
  }, 0);
}
