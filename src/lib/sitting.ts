/** Which card comes next, and how far along a sitting is. */
import { daysBetween } from "./days";
import { partName, type Go } from "./goes";
import { finishVerse, goFor, todaysCards, type Progress } from "./plan";
import { BY_HEART, isWaiting, type Level } from "./schedule";
import { goalFor, moreCards, turnsLeft, turnsOn } from "./turns";
import type { Verse } from "./verses";

export type Sitting = {
  /** Today's cards, extra ones after them, or only what one verse still has today. */
  kind: "today" | "more" | "one";
  /** Extra ones of a single verse, opened from My verses. */
  isSolo?: boolean;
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
  /** The verses it goes through, for the bar at the top. */
  order: string[];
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
  const order = kind === "today" ? orderOf(progress, day) : kind === "one" ? [id] : [];
  return { kind, id, turn: 0, rest: [], again: [], order, right, day, ...(level ? { level } : {}) };
}

/** Today's verses: the ones that are done, then the rest in the order they come. */
function orderOf(progress: Progress, day: Date): string[] {
  const left = todaysCards(progress, day).map(({ id }) => id);
  const done = progress.verses
    .filter((verse) => (turnsOn(verse, day)?.of ?? 0) > 0 && !left.includes(verse.id))
    .map(({ id }) => id);
  return [...done, ...left];
}

/** One verse on its own: what it still has today, or as many extra goes as it wants. */
export function startOne(progress: Progress, id: string, today: Date): Sitting {
  const verse = progress.verses.find((one) => one.id === id);
  const isNew = verse?.lastSaid === "" && !verse.old;
  if (!verse || isNew || turnsLeft(verse, today) > 0) {
    return startSitting("one", id, progress, today);
  }
  const more = goalFor(verse, progress.settings?.size) - 1;
  const rest = Array.from({ length: more }, () => id);
  return { ...startSitting("more", id, progress, today), rest, isSolo: true };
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
  /** It is the very next card, practised this way. A passage says which part of it. */
  now: { how: Go["how"]; part?: string | undefined } | undefined;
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
    now: again && next.id === verse.id ? nowOf(progress, after.progress, verse, today) : undefined,
    due: (verse ?? after.joined)?.due ?? "",
    byHeart: verse !== undefined && verse.step >= BY_HEART,
    left: next ? cardsLeft(after.progress, next) : 0,
  };
}

function nowOf(before: Progress, after: Progress, verse: Verse, today: Date) {
  const was = before.verses.find(({ id }) => id === verse.id) ?? verse;
  const go = goFor(after, verse, today);
  return { how: go.how, part: partName(verse, goFor(before, was, today), go) };
}

export type Bar = { done: number; total: number; isNow: boolean };

/** One bar for every verse of the sitting, filled as far as its day has come. */
export function barsOf(progress: Progress, sitting: Sitting): Bar[] {
  const { day, right, id } = sitting;
  const left = cardsLeft(progress, sitting);
  const ids = sitting.order.includes(id) ? sitting.order : [];
  if (ids.length === 0) return [{ done: right, total: right + left, isNow: true }];
  return ids.map((one) => {
    const verse = progress.verses.find((each) => each.id === one);
    const isNow = one === id;
    if (!verse) return { done: 1, total: 1, isNow }; // Joined into a passage, so it is done.
    const said = turnsOn(verse, day)?.right ?? 0;
    const more = leftOf(verse, progress, sitting);
    const total = Math.max(1, said + more);
    // Nothing more to say today is a full bar, also when it was left for another day.
    return { done: more === 0 ? total : said, total, isNow };
  });
}

/** How often a verse is still to be said in this sitting. The one on screen counts once at least. */
function leftOf(verse: Verse, progress: Progress, { id, day }: Sitting): number {
  const size = progress.settings?.size;
  if (verse.id !== id) return turnsLeft(verse, day, size);
  // A new one started early isn't due yet, so its goal is counted as if it were.
  const isNew = verse.lastSaid === "" && (!verse.old || isWaiting(verse));
  const early = isNew ? { ...verse, due: "0" } : verse;
  return Math.max(1, turnsLeft(early, day, size));
}

/** Cards still to say, with the one on screen. */
export function cardsLeft(progress: Progress, sitting: Sitting): number {
  if (sitting.kind === "more") return sitting.rest.length + 1;
  const isOne = sitting.kind === "one";
  return progress.verses.reduce((sum, verse) => {
    if (isOne && verse.id !== sitting.id) return sum;
    return sum + leftOf(verse, progress, sitting);
  }, 0);
}

/** Cards said right earlier today, for picking up where it was left. */
function rightToday(verses: Verse[], today: Date): number {
  return verses.reduce((sum, verse) => {
    const turns = turnsOn(verse, today);
    return sum + (turns ? Math.min(turns.right, turns.of) : 0);
  }, 0);
}
