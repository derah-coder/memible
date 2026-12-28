/**
 * The rules of the backup: what this phone remembers about it, and how two copies become one.
 * Talking to the internet is in cloud.ts.
 */
import { versesIn } from "./bible";
import type { Progress } from "./plan";
import { isWaiting, LEARNED } from "./schedule";
import type { Verse } from "./verses";

const KEY = "memible.backup.v1";
/** A code from the email works for about this long. */
const CODE_LASTS = 60 * 60 * 1000;

export type Backup = {
  /** Whose copy it is. Without one, backup is off. */
  email?: string | undefined;
  /** The number of the copy this phone last saw, or 0 for none. */
  copy: number;
  /** Something here isn't in the copy yet. */
  unsaved: boolean;
  /** Goes up with every change, so a save can tell whether another tab changed something. */
  edits?: number;
  /** Already asked once, so never again. */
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

/** Asks once, when the first verse is learned and there is something to lose. */
export function shouldAsk(backup: Backup, progress: Progress): boolean {
  const learned = progress.verses.some((verse) => verse.said >= LEARNED);
  return backup.ready === true && !backup.email && !backup.asked && learned;
}

/** Every verse, counting each one inside a joined passage. */
export function countVerses(progress: Progress): number {
  return progress.verses.reduce((sum, { id }) => sum + versesIn(id).length, 0);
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
  return order >= 0 ? mine : theirs;
}

/**
 * Two phones that both moved on become one. Nothing learned on either is lost, so a verse
 * removed on only one of them stays.
 */
export function mergeProgress(mine: Progress, theirs: Progress): Progress {
  const byId = new Map(mine.verses.map((verse) => [verse.id, verse]));
  for (const verse of theirs.verses) {
    const known = byId.get(verse.id);
    byId.set(verse.id, known ? further(known, verse) : verse);
  }
  // A passage joined on one phone takes the place of its single verses.
  const joined = new Set(
    [...byId.keys()].filter((id) => versesIn(id).length > 1).flatMap((id) => versesIn(id)),
  );
  const verses = [...byId.values()].filter(({ id }) => !joined.has(id));
  const have = new Set(verses.map(({ id }) => id));
  const waiting = new Set(verses.filter(isWaiting).map(({ id }) => id));
  const bundled = new Set(mine.bundles.flatMap(({ verseIds }) => verseIds));
  const days = { ...theirs.wordsByDay };
  for (const [day, words] of Object.entries(mine.wordsByDay)) {
    days[day] = Math.max(words, days[day] ?? 0);
  }
  const gone = new Map([...theirs.removed, ...mine.removed].map((verse) => [verse.id, verse]));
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
    removed: [...gone.values()].filter(({ id }) => !have.has(id) && !joined.has(id)),
    wordsByDay: days,
  };
}
