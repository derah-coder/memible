/**
 * The rules of the backup: what this phone remembers about it, and how two copies become one.
 * Talking to the internet is in cloud.ts.
 */
import { versesIn } from "./bible";
import { dayKey } from "./days";
import type { Progress } from "./plan";
import { isWaiting } from "./schedule";
import type { Verse } from "./verses";

const KEY = "memible.backup.v1";
/** A code from the email works for about this long. */
const CODE_LASTS = 60 * 60 * 1000;
/** Someone who said "Not now" this often isn't asked again. The way in stays on You. */
export const MOST_ASKS = 2;

export type Backup = {
  /** Whose copy it is. Without one, backup is off. */
  email?: string | undefined;
  /** The number of the copy this phone last saw, or 0 for none. */
  copy: number;
  /** Something here isn't in the copy yet. */
  unsaved: boolean;
  /** Goes up with every change, so a save can tell whether another tab changed something. */
  edits?: number;
  /** How often it asked for an email by itself, and the last day it did. */
  asks?: number;
  askedOn?: string | undefined;
  /** From versions that only ever asked once. */
  asked?: boolean;
  /** An email was sent here, from this screen. Reading it can make a phone reload the app. */
  sent?: { to: string; at: number; from?: "backup" | "restore" } | undefined;
  /** The online side is set up. */
  ready?: boolean;
};

const OFF: Backup = { copy: 0, unsaved: false };

export function readBackup(): Backup {
  try {
    return { ...OFF, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Backup>) };
  } catch {
    return OFF;
  }
}

export function writeBackup(backup: Backup): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(backup));
  } catch {
    /* Storage unavailable: it asks for the email again next time. */
  }
}

/** Another tab changed something about the backup. */
export function isBackupKey(key: string | null): boolean {
  return key === KEY;
}

/** Where a code is on its way to, if it still works. */
export function waitingFor(backup: Backup, now = Date.now()): string | undefined {
  return backup.sent && now - backup.sent.at < CODE_LASTS ? backup.sent.to : undefined;
}

const asksOf = ({ asks, asked }: Backup) => asks ?? (asked ? 1 : 0);

/** Whether to ask for an email once a verse is done: after the first one, and on one later day. */
export function shouldAsk(backup: Backup, today: Date): boolean {
  if (backup.ready !== true || backup.email) return false;
  return asksOf(backup) < MOST_ASKS && backup.askedOn !== dayKey(today);
}

/** What to remember when it asks. */
export function askedNow(backup: Backup, today: Date): Partial<Backup> {
  return { asks: asksOf(backup) + 1, askedOn: dayKey(today) };
}

/** Every verse, counting each one inside a joined passage, and none of them twice. */
export function countVerses(progress: Pick<Progress, "verses">): number {
  return new Set(progress.verses.flatMap(({ id }) => versesIn(id))).size;
}

/**
 * The one said on more days, then the one said last. Days come first, or picking a known verse
 * again on a new phone would undo years of it. A verse that has opened beats the same
 * one still waiting.
 */
function further(mine: Verse, theirs: Verse): Verse {
  const order =
    mine.said - theirs.said ||
    mine.lastSaid.localeCompare(theirs.lastSaid) ||
    (mine.turns?.done ?? 0) - (theirs.turns?.done ?? 0) ||
    Number(!isWaiting(mine)) - Number(!isWaiting(theirs));
  const [one, other] = order >= 0 ? [mine, theirs] : [theirs, mine];
  // A passage joined by an older version doesn't know where its verses end.
  return !one.ends && other.ends && one.text === other.text ? { ...one, ends: other.ends } : one;
}

/** What is left on one phone after starting over on another: what was said on a later day. */
function sinceStart(progress: Progress, start = 0): Progress {
  if ((progress.startedOver ?? 0) >= start) return progress;
  const day = dayKey(new Date(start));
  const later = Object.entries(progress.wordsByDay).filter(([one]) => one > day);
  return {
    ...progress,
    verses: progress.verses.filter(({ lastSaid }) => lastSaid > day),
    removed: [],
    wordsByDay: Object.fromEntries(later),
    startedOver: start,
  };
}

/**
 * Two phones that both moved on become one. Nothing learned on either is lost, so a verse
 * removed on only one of them stays. Only starting over holds for both.
 */
export function mergeProgress(one: Progress, other: Progress): Progress {
  const mine = sinceStart(one, other.startedOver);
  const theirs = sinceStart(other, one.startedOver);
  const byId = new Map(mine.verses.map((verse) => [verse.id, verse]));
  for (const verse of theirs.verses) {
    const known = byId.get(verse.id);
    byId.set(verse.id, known ? further(known, verse) : verse);
  }
  // A passage made on one phone takes the place of its single verses, and of shorter passages.
  const passages = [...byId.keys()].map(versesIn).filter((ids) => ids.length > 1);
  const isInside = (id: string) => {
    const mine = versesIn(id);
    return passages.some(
      (ids) => ids.length > mine.length && mine.every((one) => ids.includes(one)),
    );
  };
  const joined = new Set([...byId.keys()].filter(isInside));
  const verses = [...byId.values()].filter(({ id }) => !joined.has(id));
  const have = new Set(verses.map(({ id }) => id));
  const waiting = new Set(verses.filter(isWaiting).map(({ id }) => id));
  const bundled = new Set(mine.bundles.flatMap(({ verseIds }) => verseIds));
  const days = { ...theirs.wordsByDay };
  for (const [day, words] of Object.entries(mine.wordsByDay)) {
    days[day] = Math.max(words, days[day] ?? 0);
  }
  // What was learned of those is kept, in case they are ever added one at a time again.
  const replaced = [...byId.values()].filter(({ id, said }) => joined.has(id) && said > 0);
  const gone = new Map(
    [...theirs.removed, ...mine.removed, ...replaced].map((verse) => [verse.id, verse]),
  );
  return {
    ...theirs,
    ...mine,
    verses,
    queue: [...new Set([...mine.queue, ...theirs.queue])].filter((id) => waiting.has(id)),
    bundles: [
      ...mine.bundles,
      // A verse belongs to one bundle.
      ...theirs.bundles.map((bundle) => ({
        ...bundle,
        verseIds: bundle.verseIds.filter((id) => !bundled.has(id)),
      })),
    ]
      .map((bundle) => ({ ...bundle, verseIds: bundle.verseIds.filter((id) => have.has(id)) }))
      .filter(({ verseIds }) => verseIds.length > 0),
    removed: [...gone.values()].filter(({ id }) => !have.has(id)),
    wordsByDay: days,
    // What was only chosen on the other phone holds here too.
    ...(mine.settings && theirs.settings
      ? { settings: { ...theirs.settings, ...mine.settings } }
      : {}),
    // The same one whichever phone goes first.
    ...(mine.person && theirs.person
      ? { person: mine.person < theirs.person ? mine.person : theirs.person }
      : {}),
  };
}

/**
 * The first time a phone and an online copy meet, both sets are kept. Having started over with
 * one of them says nothing about the other.
 */
export function joinProgress(one: Progress, other: Progress): Progress {
  const { startedOver: _, ...mine } = one;
  const { startedOver, ...theirs } = other;
  return { ...mergeProgress(mine, theirs), ...(startedOver ? { startedOver } : {}) };
}
