/** Which card comes next, and how far along a sitting is. */
import { finishVerse, levelFor, todaysCards, type Progress } from "./plan";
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
  /** Said right so far in an extra round. */
  right: number;
};

export function startSitting(kind: Sitting["kind"], id: string, level?: Level): Sitting {
  return { kind, id, turn: 0, rest: [], again: [], right: 0, ...(level ? { level } : {}) };
}

/** Another few cards, after today's are done. */
export function startMore(progress: Progress, today: Date): Sitting | undefined {
  const [id, ...rest] = moreCards(progress.verses, today);
  return id === undefined ? undefined : { ...startSitting("more", id), rest };
}

type After = {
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
  today: Date,
): After {
  const finished = finishVerse(progress, sitting.id, missed, today, level);
  const next = nextCard(finished.progress, sitting, missed, today);
  return { ...finished, ...(next ? { next } : {}) };
}

function nextCard(progress: Progress, now: Sitting, missed: boolean, today: Date) {
  const { level: _level, ...sitting } = now;
  const turn = sitting.turn + 1;
  if (sitting.kind === "one") return undefined;
  if (sitting.kind === "today") {
    const id = todaysCards(progress, today)[0]?.id;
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
    right: sitting.right + (missed ? 0 : 1),
  };
}

export type Outcome = {
  /** It returns before this sitting is over. */
  again: boolean;
  /** It is the very next card, with this much help. */
  now: Level | undefined;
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
  today: Date,
): Outcome {
  const after = finishCard(progress, sitting, missed, level, today);
  const { next } = after;
  const verse = after.progress.verses.find(({ id }) => id === sitting.id);
  const again =
    verse !== undefined &&
    next !== undefined &&
    (next.kind === "today"
      ? turnsLeft(verse, today) > 0
      : [next.id, ...next.rest].includes(verse.id));
  return {
    again,
    now: again && next.id === verse.id ? levelFor(after.progress, verse, today) : undefined,
    due: (verse ?? after.joined)?.due ?? "",
    byHeart: verse !== undefined && verse.step >= BY_HEART,
    left: next ? cardsLeft(after.progress, next, today) : 0,
  };
}

/** Cards still to say, with the one on screen. */
export function cardsLeft(progress: Progress, sitting: Sitting, today: Date): number {
  if (sitting.kind === "one") return 1;
  if (sitting.kind === "more") return sitting.rest.length + 1;
  return progress.verses.reduce((sum, verse) => {
    if (verse.id !== sitting.id) return sum + turnsLeft(verse, today);
    // One started early isn't due yet, so its goal is counted as if it were.
    const early = verse.lastSaid === "" && !isWaiting(verse) ? { ...verse, due: "0" } : verse;
    return sum + Math.max(1, turnsLeft(early, today));
  }, 0);
}

/** Cards said right so far. */
export function cardsRight(progress: Progress, sitting: Sitting, today: Date): number {
  if (sitting.kind === "one") return 0;
  if (sitting.kind === "more") return sitting.right;
  return progress.verses.reduce((sum, verse) => {
    const turns = turnsOn(verse, today);
    return sum + (turns ? Math.min(turns.right, turns.of) : 0);
  }, 0);
}
