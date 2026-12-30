/**
 * The daily reminder: when it comes and what it says. The words stay on this phone. The server only
 * knows when to wake it: see docs/reminders.md.
 */
import { agoLabel, dateLabel, dayKey, shiftDays } from "./days";
import { startDay, todaysCards, type Progress } from "./plan";

/* The time of day, in minutes after midnight */

export const OFFERED: readonly [name: string, minutes: number][] = [
  ["With breakfast", 480],
  ["At lunch", 750],
  ["Before bed", 1290],
];
/** The timer that sends them runs this often. */
export const STEP = 15;
const EARLIEST = 240;
const LATEST = 1425;
const EVENING = 1200;
/** When "Ask me tonight" comes back. The same time is in public/sw.js. */
export const TONIGHT = 1260;

export const moveTime = (minutes: number, by: number): number =>
  Math.max(EARLIEST, Math.min(LATEST, minutes + by));

/** "8:00 am" */
export function clockLabel(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const rest = String(minutes % 60).padStart(2, "0");
  return `${hour % 12 || 12}:${rest} ${hour < 12 ? "am" : "pm"}`;
}

/* What this phone remembers about it */

export type Saved = {
  on?: boolean;
  /** Which of the three times, and what each of them is set to. */
  pick: number;
  times: number[];
  /** It asked once at the end of a day, and doesn't do that again. */
  asked?: boolean;
  /** They said no, or turned it off. It isn't offered again, and stays on You. */
  no?: boolean;
  /** Needed to ask the phone for an address. Without it the online side isn't set up. */
  key?: string | undefined;
  /** What the server was told last. */
  sent?: string | undefined;
};
const KEY = "memible.reminder.v1";
const NEW: Saved = { pick: 0, times: OFFERED.map(([, minutes]) => minutes) };

export function readReminder(): Saved {
  try {
    const saved = { ...NEW, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>) };
    const isWhole =
      Array.isArray(saved.times) &&
      saved.times.length === OFFERED.length &&
      saved.times.every(Number.isInteger) &&
      saved.times[saved.pick] !== undefined;
    return isWhole ? saved : NEW;
  } catch {
    return NEW;
  }
}

export function writeReminder(saved: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* Storage unavailable: it is off again the next time. */
  }
}

export const isReminderKey = (key: string | null): boolean => key === KEY;

export const timeOf = ({ pick, times }: Pick<Saved, "pick" | "times">): number =>
  times[pick] ?? 480;

/* What it says, and on which days */

export type Note = {
  /** In milliseconds, like Date.now(). */
  at: number;
  title: string;
  body: string;
  /** The title when they ask for it again tonight. */
  tonight?: string;
  /** Not one of the daily ones: the first hello, or tonight's. */
  extra?: "hello" | "tonight";
};

/** Every day for a week, then once a week, and after two months not at all. */
const DAYS = [0, 1, 2, 3, 4, 5, 6, 7, 14, 21, 28, 35, 42, 49, 56];
const WEEK_AWAY = 7;
/** Verses said once a year are the longest to wait for. */
const LONGEST_WAIT = 370;

export function saidOn(progress: Progress, today: Date): boolean {
  const day = dayKey(today);
  return (
    (progress.wordsByDay[day] ?? 0) > 0 || progress.verses.some(({ lastSaid }) => lastSaid === day)
  );
}

/** The cards on a day to come, if nothing is said until then. */
const cardsOn = (progress: Progress, day: Date) => todaysCards(startDay(progress, day), day);

/**
 * All the reminders there will be if they don't come back. Opening the app or saying a verse
 * starts the count again. A day without cards has none, and neither has one they practised on.
 */
export function plannedNotes(progress: Progress, now: Date, minutes: number): Note[] {
  let first = saidOn(progress, now) ? 1 : 0;
  while (first < LONGEST_WAIT && cardsOn(progress, shiftDays(now, first)).length === 0) first += 1;
  if (first === LONGEST_WAIT) return [];
  return DAYS.flatMap((away) => {
    const day = shiftDays(now, first + away);
    // Noon first, so a clock that changes that night can't move it to another day.
    day.setHours(12, 0, 0, 0);
    const at = new Date(day);
    at.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    if (at.getTime() <= now.getTime()) return [];
    return noteOn(progress, day, at.getTime(), minutes, away >= WEEK_AWAY) ?? [];
  });
}

function noteOn(
  progress: Progress,
  day: Date,
  at: number,
  minutes: number,
  isLongAway: boolean,
): Note | undefined {
  const cards = cardsOn(progress, day);
  const [verse] = cards;
  if (!verse) return undefined;
  const { reference, lastSaid } = verse;
  if (isLongAway) {
    const count = cards.length === 1 ? "one card" : `${cards.length} cards`;
    const body = cards.length > 3 ? "Start again with just one." : `Just ${count} to start again.`;
    return { at, title: `${reference}, whenever you like`, body };
  }
  const tonight = `${reference}, before you sleep?`;
  const body = lastSaid
    ? `You last said it ${lowerFirst(agoLabel(lastSaid, day))}.`
    : "Your next verse is open.";
  if (minutes >= EVENING) return { at, title: tonight, body };
  const title = lastSaid ? `Can you still say ${reference}?` : `Ready for ${reference}?`;
  return { at, title, body, tonight };
}

const lowerFirst = (label: string) => label.charAt(0).toLowerCase() + label.slice(1);

/** Comes straight after turning it on, so they know that it works. */
export function helloNote(notes: Note[], now: Date, minutes: number): Note {
  const [next] = notes;
  const day = next ? dateLabel(dayKey(new Date(next.at)), now) : "soon";
  return {
    at: now.getTime(),
    title: "Reminders are on",
    body: `See you ${day} at ${clockLabel(minutes)}.`,
    extra: "hello",
  };
}

const HELLO_LASTS = 10 * 60 * 1000;

/** The new ones, with what is still to come from before: tonight's, or a hello on its way. */
export function joinNotes(before: Note[], next: Note[], now: Date, isSaid: boolean): Note[] {
  const time = now.getTime();
  const kept = before.filter(({ extra, at }) =>
    extra === "hello" ? at > time - HELLO_LASTS : extra === "tonight" && at > time && !isSaid,
  );
  return [...kept, ...next].sort((a, b) => a.at - b.at);
}

/* On the server, where anything can come in */

export type Wake = { address: string; was?: string; times: number[]; hello?: boolean };

const MOST = { times: 20, address: 1000, days: 440 };
const DAY = 86_400_000;
/** Where browsers have their messages delivered. Nothing is ever sent to any other place. */
const PLACES =
  /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/;

export function isAddress(value: unknown): value is string {
  if (typeof value !== "string" || value.length > MOST.address) return false;
  try {
    const { protocol, hostname, port, username, password } = new URL(value);
    return protocol === "https:" && PLACES.test(hostname) && !port && !username && !password;
  } catch {
    return false;
  }
}

/** Only what the app could have sent. */
export function readWake(data: unknown, now: Date): Wake | undefined {
  const { address, was, times, hello } = (data ?? {}) as Partial<Record<keyof Wake, unknown>>;
  if (!isAddress(address) || (was !== undefined && !isAddress(was))) return undefined;
  if (!Array.isArray(times) || times.length > MOST.times) return undefined;
  const isTime = (time: unknown): time is number =>
    Number.isInteger(time) &&
    (time as number) > now.getTime() - DAY &&
    (time as number) < now.getTime() + MOST.days * DAY;
  if (!times.every(isTime)) return undefined;
  return { address, ...(was ? { was } : {}), times, hello: hello === true };
}
