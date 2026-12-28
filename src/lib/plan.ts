/**
 * What happens to the verses when one is added, said or removed. Every function takes the
 * progress and gives back a new one, so an earlier one can be kept for Undo.
 */
import { placeOf, rangeLabel, referenceFor, tidyQuotes, versesIn, type BibleVerse } from "./bible";
import { dayKey, daysBetween, parseDay, shiftDays } from "./days";
import {
  comeBack,
  dueVerses,
  easier,
  isByHeart,
  isLearning,
  isWaiting,
  LEARNED,
  nextReview,
  suggestedLevel,
  type Level,
  type Review,
} from "./schedule";
import { levelOf, nextExercise, type Exercise } from "./exercises";
import { inTurn, saidToday, takeTurn, turnsLeft, turnsOn } from "./turns";
import type { Bundle, Verse } from "./verses";
import { wordsOf } from "./words";

export type Progress = {
  version: 2;
  verses: Verse[];
  /** Verses waiting to open, next one first. */
  queue: string[];
  bundles: Bundle[];
  /** Kept so that adding one again picks up where it left off. */
  removed: Verse[];
  wordsByDay: Record<string, number>;
  /** The short first day after a long break. */
  welcome?: { day: string; ids: string[] };
  /** Said yes to "Can Memible listen?" */
  listens?: boolean;
};

export function newProgress(verses: Verse[] = []): Progress {
  return { version: 2, verses, queue: [], bundles: [], removed: [], wordsByDay: {} };
}

/** Cards left waiting this many days, with nothing said since, make the first day back short. */
const LONG_BREAK = 14;
const FIRST_DAY_BACK = 3;
/** The rest come back over about this many days. */
const SPREAD = 7;

const change = (progress: Progress, id: string, patch: Partial<Verse>): Progress => ({
  ...progress,
  verses: progress.verses.map((verse) => (verse.id === id ? { ...verse, ...patch } : verse)),
});

/* Opening the next verse */

/** The bundle verses being learned. A single verse someone added on its own holds nothing up. */
function learning(progress: Progress): Verse[] {
  return progress.verses.filter((verse) => isLearning(verse) && bundleOf(progress, verse.id));
}

/** Opens the next waiting verse, unless another new one is still being learned. */
export function openNext(progress: Progress, due: string, offered?: string): Progress {
  const id = progress.queue[0];
  if (id === undefined || learning(progress).length > 0) return progress;
  return {
    ...change(progress, id, { due, ...(offered ? { offered } : {}) }),
    queue: progress.queue.slice(1),
  };
}

/** The verse that opened today because another one was learned. It can be started early. */
export function offeredVerse(progress: Progress, today: Date): Verse | undefined {
  const todayKey = dayKey(today);
  return progress.verses.find((verse) => verse.offered === todayKey && verse.lastSaid === "");
}

export function leaveForTomorrow(progress: Progress, id: string): Progress {
  return change(progress, id, { offered: "" });
}

/* Adding */

type AddOptions = { name?: string; mixed?: boolean; old?: boolean };
export type Added = { progress: Progress; count: number; firstId: string | undefined };

/**
 * The first one joins today's cards. The others wait, ahead of any bundle already started.
 * Old verses never wait: one comes back each day.
 */
export function addVerses(
  progress: Progress,
  found: BibleVerse[],
  today: Date,
  { name, mixed = false, old = false }: AddOptions = {},
): Added {
  const todayKey = dayKey(today);
  const ids = found.map((verse) => verse.id);
  // A finished passage that was removed comes back as the one card it was.
  const whole = progress.removed.filter(
    (gone) => versesIn(gone.id).length > 1 && versesIn(gone.id).every((id) => ids.includes(id)),
  );
  const cards = [...progress.verses, ...whole];
  const have = new Set(cards.flatMap((verse) => versesIn(verse.id)));
  const fresh = found.filter((verse) => !have.has(verse.id));
  const waiting: string[] = [];
  const added = fresh.map((verse, i): Verse => {
    const before = progress.removed.find(
      (gone) => gone.id === verse.id && gone.version === verse.version,
    );
    if (before && before.said > 0) return dueToday(before, todayKey);
    const blank = { ...verse, said: 0, step: -1, lastSaid: "" };
    if (old) return { ...blank, old: true, due: dayKey(shiftDays(today, i)) };
    if (i === 0) return { ...blank, due: todayKey };
    waiting.push(verse.id);
    return { ...blank, due: "" };
  });
  const joined = new Set(
    cards.flatMap((verse) => (versesIn(verse.id).length > 1 ? versesIn(verse.id) : [])),
  );
  const bundled = ids.filter((id) => !joined.has(id));
  const isBundle = !old && bundled.length > 1;
  const bundle: Bundle = {
    id: `${name ?? "bundle"}-${todayKey}-${progress.bundles.length}`,
    name: nameFor({ name: name ?? referenceOf(ids), mixed }, ids, bundled),
    mixed,
    verseIds: bundled,
  };
  return {
    count: fresh.length + whole.reduce((sum, verse) => sum + versesIn(verse.id).length, 0),
    firstId: whole[0]?.id ?? fresh[0]?.id,
    progress: {
      ...progress,
      verses: [...progress.verses, ...whole.map((verse) => dueToday(verse, todayKey)), ...added],
      queue: [...waiting, ...progress.queue],
      bundles:
        isBundle && fresh.length > 0
          ? [
              // A verse belongs to one bundle, the newest that has it.
              ...withoutVerses(progress.bundles, bundled),
              bundle,
            ]
          : progress.bundles,
      removed: progress.removed.filter((gone) => !ids.includes(gone.id) && !whole.includes(gone)),
    },
  };
}

/** One that comes back after being removed is due today, unless it was already said today. */
function dueToday(verse: Verse, todayKey: string): Verse {
  return verse.lastSaid === todayKey ? verse : { ...verse, due: todayKey };
}

function withoutVerses(bundles: Bundle[], ids: string[]): Bundle[] {
  return bundles
    .map((bundle) => {
      const verseIds = bundle.verseIds.filter((id) => !ids.includes(id));
      return { ...bundle, name: nameFor(bundle, bundle.verseIds, verseIds), verseIds };
    })
    .filter((bundle) => bundle.verseIds.length > 0);
}

/** "Psalm 100", with no verse numbers, means the whole chapter. */
const isChapter = (name: string) => /^[1-3]?[A-Za-z ]+ \d+$/.test(name);

/** A bundle named after a whole chapter loses that name once a verse is left out. */
function nameFor(bundle: Pick<Bundle, "name" | "mixed">, all: string[], left: string[]): string {
  const whole = left.length === all.length || bundle.mixed || !isChapter(bundle.name);
  return whole ? bundle.name : referenceOf(left);
}

/** "Psalm 34:1–3" for verses of one chapter, or a plain name for a mix. */
export function referenceOf(ids: string[]): string {
  const places = ids.map(placeOf);
  const first = places[0];
  if (!first) return "";
  const together = places.every(
    (place) => place.book === first.book && place.chapter === first.chapter,
  );
  if (!together) return "Your verses";
  return referenceFor(
    first.book,
    first.chapter,
    places.map((place) => place.verse),
  );
}

/** Verses that follow each other can become one card. Anything else stays separate. */
export function isPassage(ids: string[]): boolean {
  const places = ids.map(placeOf);
  return places.every((place, i) => {
    const last = places[i - 1];
    return (
      !last ||
      (place.book === last.book && place.chapter === last.chapter && place.verse === last.verse + 1)
    );
  });
}

/** About how long a bundle takes: 4 days a verse. */
export function timeFor(count: number): string {
  const days = count * 4 + 1;
  const weeks = Math.round(days / 7);
  if (weeks > 8) return `about ${Math.round(days / 30)} months`;
  return `about ${weeks} ${weeks === 1 ? "week" : "weeks"}`;
}

/* Saying */

function isShortDay(progress: Progress, id: string, today: Date): boolean {
  return progress.welcome?.day === dayKey(today) && progress.welcome.ids.includes(id);
}

/** How the verse is practised if its card is opened now. */
export function exerciseFor(progress: Progress, verse: Verse, today: Date): Exercise {
  const turns = turnsOn(verse, today);
  return turns ? nextExercise(verse, turns) : firstLevel(progress, verse, today);
}

/** The help it comes with. */
export function levelFor(progress: Progress, verse: Verse, today: Date): Level {
  return levelOf[exerciseFor(progress, verse, today)];
}

/** Each day starts with a real try. After a long break it is one level easier. */
function firstLevel(progress: Progress, verse: Verse, today: Date): Level {
  const tried = verse.lastSaid !== "";
  if (verse.old && !tried) return "Memory";
  // Three weeks apart means it was known by heart last time, however few days it took.
  const level = verse.step >= 3 ? "Memory" : suggestedLevel(verse.said);
  return isShortDay(progress, verse.id, today) ? easier(level) : level;
}

/** When a verse comes back if it is said now. */
export function reviewFor(progress: Progress, verse: Verse, missed: boolean, today: Date): Review {
  // The first time each day decides. Saying it again that day is only practice.
  if (verse.lastSaid === dayKey(today)) return { step: verse.step, due: verse.due };
  const tomorrow = dayKey(shiftDays(today, 1));
  if (verse.lastSaid === "") {
    // An old verse that is still there skips ahead three weeks.
    return verse.old && !missed ? comeBack(3, today) : comeBack(0, today);
  }
  if (isShortDay(progress, verse.id, today)) {
    // After a break it repeats its last wait instead of moving up.
    if (!missed) return comeBack(verse.step, today);
    return { step: nextReview(verse, true, today).step, due: tomorrow };
  }
  const review = nextReview(verse, missed, today);
  const early = verse.due > dayKey(today);
  if (!early) return review;
  // Said ahead of time: knowing it changes nothing, missing it brings it back sooner.
  if (!missed) return { step: verse.step, due: verse.due };
  return { step: review.step, due: review.due < verse.due ? review.due : verse.due };
}

export type Finished = { progress: Progress; joined?: Verse };

export function finishVerse(
  progress: Progress,
  id: string,
  missed: boolean,
  today: Date,
  used?: Level,
  /** Tapping isn't saying, so those words aren't counted. */
  aloud = true,
): Finished {
  const verse = progress.verses.find((one) => one.id === id);
  if (!verse) return { progress };
  const todayKey = dayKey(today);
  const suggested = levelFor(progress, verse, today);
  const turns = { missed, level: used ?? suggested, suggested };
  const said = verse.lastSaid === todayKey ? verse.said : verse.said + 1;
  const words = aloud ? wordsOf(verse.text).length : 0;
  let next = change(progress, id, {
    ...reviewFor(progress, verse, missed, today),
    said,
    lastSaid: todayKey,
    offered: "",
    turns: takeTurn(verse, turns, today, saidToday(progress.verses, today) + 1),
  });
  next = {
    ...next,
    // One that was still waiting its turn has just been started.
    queue: next.queue.filter((one) => one !== id),
    wordsByDay: { ...next.wordsByDay, [todayKey]: (next.wordsByDay[todayKey] ?? 0) + words },
  };
  // The passage waits until all of its verses are done for the day, so it doesn't cut the
  // practice short. If that never happened, it joins the next time one of them is said.
  const isLate = verse.said >= LEARNED && verse.lastSaid !== todayKey;
  const isBusy = bundleOf(next, id)?.verseIds.some((one) => {
    const other = next.verses.find((each) => each.id === one);
    return other && !(isLate && one === id) && turnsLeft(other, today) > 0;
  });
  const joined = said >= LEARNED && !isBusy ? join(next, id, today) : undefined;
  if (joined) next = joined.progress;
  const learned = verse.said < LEARNED && said >= LEARNED;
  if (learned) next = openNext(next, dayKey(shiftDays(today, 1)), todayKey);
  return joined ? { progress: next, joined: joined.verse } : { progress: next };
}

/** Once every verse of a passage is learned, they become one card. */
function join(progress: Progress, id: string, today: Date) {
  const bundle = bundleOf(progress, id);
  if (!bundle || bundle.mixed || bundle.verseIds.length < 2) return undefined;
  const verses = bundle.verseIds.flatMap(
    (one) => progress.verses.find((verse) => verse.id === one) ?? [],
  );
  if (verses.length < bundle.verseIds.length) return undefined;
  if (!verses.every((verse) => verse.said >= LEARNED && !isWaiting(verse))) return undefined;
  if (!isPassage(bundle.verseIds)) return undefined;
  const first = placeOf(bundle.verseIds[0] ?? "");
  const numbers = bundle.verseIds.map((one) => placeOf(one).verse);
  const one: Verse = {
    id: `${first.book}.${first.chapter}.${rangeLabel(numbers).replace("–", "-")}`,
    // "Psalm 100" when the bundle was named that, "Psalm 34:1–3" otherwise.
    reference: isChapter(bundle.name) ? bundle.name : referenceOf(bundle.verseIds),
    text: tidyQuotes(verses.map((verse) => verse.text).join(" ")),
    version: verses[0]?.version ?? "BSB",
    said: LEARNED,
    ...comeBack(2, today),
    lastSaid: dayKey(today),
  };
  return {
    verse: one,
    progress: {
      ...progress,
      verses: [...progress.verses.filter((verse) => !bundle.verseIds.includes(verse.id)), one],
      bundles: progress.bundles.filter((other) => other.id !== bundle.id),
    },
  };
}

/* Removing and changing */

export function removeVerse(progress: Progress, id: string): Progress {
  const verse = progress.verses.find((one) => one.id === id);
  if (!verse) return progress;
  const { offered: _offered, turns: _turns, ...kept } = verse;
  const next: Progress = {
    ...progress,
    verses: progress.verses.filter((one) => one.id !== id),
    queue: progress.queue.filter((one) => one !== id),
    bundles: withoutVerses(progress.bundles, [id]),
    removed: [
      ...progress.removed.filter((gone) => gone.id !== id),
      ...(verse.said > 0 ? [kept] : []),
    ],
  };
  // If it was the one being learned, the next one takes its day.
  return isLearning(verse) ? openNext(next, verse.due) : next;
}

/** New words mean learning it again, starting tomorrow. */
export function changeWords(progress: Progress, words: BibleVerse, today: Date): Progress {
  return change(progress, words.id, {
    text: words.text,
    version: words.version,
    said: 0,
    step: -1,
    lastSaid: "",
    old: false,
    due: dayKey(shiftDays(today, 1)),
  });
}

/* Bundles */

export function bundleOf(progress: Progress, id: string): Bundle | undefined {
  return progress.bundles.find((bundle) => bundle.verseIds.includes(id));
}

/** How a bundle verse is named: "verse 4" in a passage, "John 14:27" in a mix. */
export function nameIn(bundle: Pick<Bundle, "mixed">, id: string): string {
  const { book, chapter, verse } = placeOf(id);
  return bundle.mixed ? referenceFor(book, chapter, [verse]) : `verse ${verse}`;
}

/** What opens once this verse is learned, if anything does. */
export function opensAfter(progress: Progress, id: string): string | undefined {
  const next = progress.queue[0];
  const others = learning(progress).filter((verse) => verse.id !== id);
  if (next === undefined || others.length > 0) return undefined;
  const mine = bundleOf(progress, id);
  return mine && mine === bundleOf(progress, next)
    ? nameIn(mine, next)
    : nameIn({ mixed: true }, next);
}

/** Which day of learning today is. Saying it again on the same day doesn't start the next one. */
export function learningDay(verse: Verse, today: Date): number {
  return verse.lastSaid === dayKey(today) ? verse.said : verse.said + 1;
}

/** "Day 2 of 3, then verse 4 opens", for the card on home. */
export function bundleLine(progress: Progress, verse: Verse, today: Date): string | undefined {
  if (!isLearning(verse) || !bundleOf(progress, verse.id)) return undefined;
  const next = opensAfter(progress, verse.id);
  return `Day ${learningDay(verse, today)} of ${LEARNED}${next ? `, then ${next} opens` : ""}`;
}

/* A new day */

/** Run whenever the app opens or the day changes. */
export function startDay(progress: Progress, today: Date): Progress {
  return oneOldADay(shortDay(openNext(progress, dayKey(today)), today), today);
}

/** Old verses that piled up while someone was away still come back one a day. */
function oneOldADay(progress: Progress, today: Date): Progress {
  const waiting = progress.verses
    .filter((verse) => verse.old && verse.lastSaid === "")
    .sort((a, b) => a.due.localeCompare(b.due));
  const moved = new Map<string, string>();
  let free = today; // The first day without an old verse of its own.
  for (const verse of waiting) {
    const day = dayKey(free);
    if (verse.due < day && verse !== waiting[0]) moved.set(verse.id, day);
    const taken = moved.get(verse.id) ?? verse.due;
    free = shiftDays(taken > day ? parseDay(taken) : free, 1);
  }
  if (moved.size === 0) return progress;
  return {
    ...progress,
    verses: progress.verses.map((verse) => ({ ...verse, due: moved.get(verse.id) ?? verse.due })),
  };
}

/** After a long break: three cards today, starting with a well-known one, the rest spread out. */
function shortDay(progress: Progress, today: Date): Progress {
  const todayKey = dayKey(today);
  if (progress.welcome?.day === todayKey) return progress;
  const last = progress.verses.reduce(
    (day, verse) => (verse.lastSaid > day ? verse.lastSaid : day),
    "",
  );
  if (!last || daysBetween(today, parseDay(last)) < LONG_BREAK) return progress;
  const cards = dueVerses(progress.verses, today);
  const due = cards.filter((verse) => verse.lastSaid !== "");
  // Nothing to say for weeks is not a break: verses known well are often months apart.
  const waited = due.some((verse) => daysBetween(today, parseDay(verse.due)) >= LONG_BREAK);
  if (!waited) return progress;
  // Known best first, but a yearly verse can wait: the shakier ones need it more.
  const known = [...due].sort((a, b) => b.said - a.said || b.step - a.step);
  const easy = known.find((verse) => !isByHeart(verse)) ?? known[0];
  const rest = known.filter((verse) => verse !== easy).reverse();
  const first = rest.slice(0, FIRST_DAY_BACK - 1).reverse();
  const later = [
    ...rest.slice(FIRST_DAY_BACK - 1),
    ...cards.filter((verse) => verse.lastSaid === ""), // New ones wait until last.
  ];
  const aDay = Math.max(1, Math.ceil(later.length / SPREAD));
  const moved = new Map(
    later.map((verse, i) => [verse.id, dayKey(shiftDays(today, 1 + Math.floor(i / aDay)))]),
  );
  return {
    ...progress,
    verses: progress.verses.map((verse) => {
      const due = moved.get(verse.id);
      return due ? { ...verse, due } : verse;
    }),
    welcome: { day: todayKey, ids: [easy, ...first].flatMap((verse) => verse?.id ?? []) },
  };
}

/** Today's cards in the order they are said, with the ones to say again. */
export function todaysCards(progress: Progress, today: Date): Verse[] {
  return inTurn(firstCards(progress, today), progress.verses, today);
}

function firstCards(progress: Progress, today: Date): Verse[] {
  const due = dueVerses(progress.verses, today);
  if (progress.welcome?.day !== dayKey(today)) return due;
  const order = progress.welcome.ids;
  const at = (verse: Verse) => (order.includes(verse.id) ? order.indexOf(verse.id) : order.length);
  return [...due].sort((a, b) => at(a) - at(b));
}

/** Words said today, and the most on any day before. */
export function wordsSaid(progress: Progress, today: Date): { words: number; best: number } {
  const { [dayKey(today)]: words = 0, ...before } = progress.wordsByDay;
  return { words, best: Math.max(0, ...Object.values(before)) };
}

export function isShortDayToday(progress: Progress, today: Date): boolean {
  return progress.welcome?.day === dayKey(today);
}
