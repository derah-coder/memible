/**
 * The totals: how many people use Memible and how much they practise. Only numbers are sent, under
 * a random id: never which verses, and nothing about who it is. It can be turned off on You.
 */
import { countVerses } from "./backup";
import { dayKey, shiftDays } from "./days";
import type { Progress } from "./plan";
import { isByHeart } from "./schedule";

export type Count = {
  /** Left out when they no longer want to be counted. */
  person?: string;
  /** An id that isn't used any more, so it is forgotten. */
  was?: string;
  verses: number;
  heart: number;
  /** Words said, by day. */
  days: Record<string, number>;
};

/** What this device sent last: the numbers it had on that day. */
type Sent = { person?: string; day?: string; numbers?: string };
const KEY = "memible.count.v1";

export function readSent(): Sent {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "null") as Sent | null) ?? {};
  } catch {
    return {};
  }
}

export function writeSent(sent: Sent): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(sent));
  } catch {
    /* Storage unavailable: it is sent once more next time, which changes nothing. */
  }
}

/** What is still to be sent, or nothing when the totals already know. */
export function countOf(progress: Progress, today: Date, sent: Sent): Count | undefined {
  const { person, settings, verses, wordsByDay } = progress;
  if (settings?.uncounted)
    return sent.person ? { was: sent.person, verses: 0, heart: 0, days: {} } : undefined;
  if (!person) return undefined;
  const isKnown = sent.person === person;
  // The last day that was sent may have gone on since.
  const from = isKnown ? (sent.day ?? "") : "";
  const count: Count = {
    person,
    ...(sent.person && !isKnown ? { was: sent.person } : {}),
    verses: countVerses(progress),
    heart: countVerses({ verses: verses.filter(isByHeart) }),
    days: {
      ...Object.fromEntries(Object.entries(wordsByDay).filter(([day]) => day >= from)),
      [dayKey(today)]: wordsByDay[dayKey(today)] ?? 0,
    },
  };
  const isSame = isKnown && sent.day === dayKey(today) && sent.numbers === numbersOf(count, today);
  return isSame ? undefined : count;
}

const numbersOf = ({ verses, heart, days }: Count, today: Date) =>
  [verses, heart, days[dayKey(today)]].join(" ");

/** What to remember once it has arrived. */
export function sentBy(count: Count, today: Date): Sent {
  if (!count.person) return {};
  return { person: count.person, day: dayKey(today), numbers: numbersOf(count, today) };
}

/* On the server, where anything can come in */

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const FIRST_DAY = "2026-12-01";
const MOST = { verses: 31_102, words: 100_000, days: 1500 };
const isUpTo = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

/** Only a count that could be true. */
export function readCount(data: unknown, now: Date): Count | undefined {
  const { person, was, verses, heart, days } = (data ?? {}) as Partial<
    Record<keyof Count, unknown>
  >;
  const isId = (id: unknown): id is string => typeof id === "string" && ID.test(id);
  if (!isId(person) && !(person === undefined && isId(was))) return undefined;
  if (was !== undefined && !isId(was)) return undefined;
  if (!isUpTo(verses, MOST.verses) || !isUpTo(heart, verses)) return undefined;
  if (typeof days !== "object" || days === null) return undefined;
  const all = Object.entries(days);
  const last = dayKey(shiftDays(now, 1)); // It may already be tomorrow where they are.
  const isDay = ([day, words]: [string, unknown]) =>
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    !Number.isNaN(Date.parse(day)) &&
    day <= last &&
    isUpTo(words, MOST.words);
  if (all.length > MOST.days || !all.every(isDay)) return undefined;
  return {
    ...(person ? { person } : {}),
    ...(was ? { was } : {}),
    verses,
    heart,
    days: Object.fromEntries(all.filter(([day]) => day >= FIRST_DAY)) as Count["days"],
  };
}
