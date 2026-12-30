/** Talks to the phone and the server about reminders. The rules are in reminder.ts. */
import { isApart } from "./cloud";
import { isPublished } from "./offline";
import { joinNotes, type Note, type Wake } from "./reminder";

/** Both are also in public/sw.js, which reads the notes when it is woken. */
const REMINDERS = "reminders";
const NOTES = "/reminder-notes";

/**
 * Whether reminders can work here: they can, the phone was told to block them, it needs the app on
 * the home screen first, or it can't at all.
 */
export type Way = "can" | "blocked" | "home" | "none";

export function remindWay(): Way {
  if (!isPublished()) return "none";
  // An iPad says it is a Mac, but no Mac has a touch screen.
  const isIPhone =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (isIPhone && !isApart()) return "home";
  if (!("Notification" in window) || !("PushManager" in window)) return "none";
  return Notification.permission === "denied" ? "blocked" : "can";
}

export const isAllowed = (): boolean =>
  "Notification" in window && Notification.permission === "granted";

/** Has to run inside a tap. */
export const askPhone = (): Promise<NotificationPermission> => Notification.requestPermission();

/** The server's public key, or nothing while the online side isn't set up. */
export async function readKey(): Promise<string | undefined> {
  const response = await fetch("/reminders");
  if (!response.ok) throw new Error("No answer");
  const { key } = (await response.json()) as { key?: string | null };
  return key ?? undefined;
}

const bytesOf = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (one) => one.charCodeAt(0));

async function readNotes(): Promise<Note[]> {
  try {
    const kept = await caches.match(NOTES, { cacheName: REMINDERS });
    const notes = (await kept?.json()) as unknown;
    return Array.isArray(notes) ? (notes as Note[]) : [];
  } catch {
    return [];
  }
}

const keepNotes = async (notes: Note[]) =>
  (await caches.open(REMINDERS)).put(NOTES, Response.json(notes));

/** This phone's address. It gets a new one when it has none, or one for another key. */
async function addressFor(key: string): Promise<string> {
  const phone = await navigator.serviceWorker.getRegistration();
  if (!phone) throw new Error("The app isn’t kept on this device yet");
  const wanted = bytesOf(key);
  const now = await phone.pushManager.getSubscription();
  const used = now?.options.applicationServerKey;
  const isSame = !used || new Uint8Array(used).every((byte, i) => byte === wanted[i]);
  if (now && isSame) return now.endpoint;
  await now?.unsubscribe();
  const made = await phone.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: wanted,
  });
  return made.endpoint;
}

async function tell(wake: Wake): Promise<{ saved?: boolean; sent?: boolean }> {
  const response = await fetch("/reminders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(wake),
    keepalive: true, // They may be leaving the app.
  });
  return (await response.json()) as { saved?: boolean; sent?: boolean };
}

const timesOf = (notes: Note[]) =>
  notes.filter(({ extra }) => extra !== "hello").map(({ at }) => at);

/**
 * Leaves the notes for the service worker and gives the server their times. Gives back what the
 * server knows now.
 */
export async function keepReminders(
  key: string,
  planned: Note[],
  isSaid: boolean,
  sent: string | undefined,
): Promise<string> {
  const notes = joinNotes(await readNotes(), planned, new Date(), isSaid);
  await keepNotes(notes);
  const address = await addressFor(key);
  const times = timesOf(notes);
  const told = JSON.stringify([address, ...times]);
  if (told === sent) return told;
  const [was] = sent ? (JSON.parse(sent) as [string]) : [undefined];
  const answer = await tell({ address, times, ...(was && was !== address ? { was } : {}) });
  if (!answer.saved) throw new Error("It didn’t arrive");
  return told;
}

/** A new address can take ten seconds before it works, so the hello is tried for half a minute. */
const HELLO_PAUSES = [0, 1500, 3000, 5000, 8000, 12_000];

/** Sends the first one straight away. False when the phone never got it. */
export async function sayHello(isStillOn: () => boolean): Promise<boolean> {
  for (const pause of HELLO_PAUSES) {
    await new Promise((resolve) => setTimeout(resolve, pause));
    if (!isStillOn()) return true;
    const phone = await navigator.serviceWorker.getRegistration();
    const address = (await phone?.pushManager.getSubscription())?.endpoint;
    if (!address) return false;
    const wake = { address, times: timesOf(await readNotes()), hello: true };
    if ((await tell(wake).catch(() => undefined))?.sent) return true;
  }
  return false;
}

/** Turns it off here, and makes the server forget this phone. */
export async function dropReminders(): Promise<void> {
  const phone = await navigator.serviceWorker.getRegistration();
  const now = await phone?.pushManager.getSubscription();
  await caches.delete(REMINDERS);
  if (!now) return;
  // Without internet the server finds out by itself: this address no longer works.
  await tell({ address: now.endpoint, times: [] }).catch(() => undefined);
  await now.unsubscribe();
}

/** What the last one said is old news once the app is open. */
export async function clearShown(): Promise<void> {
  const phone = await navigator.serviceWorker.getRegistration();
  for (const one of (await phone?.getNotifications({ tag: "reminder" })) ?? []) one.close();
}
