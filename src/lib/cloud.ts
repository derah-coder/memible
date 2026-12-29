/** The only place that talks to the online backup: the email code, and one row per person. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { joinProgress, mergeProgress, type Backup } from "./backup";
import type { Progress } from "./plan";
import { isProgress } from "./progress";
import { supabase } from "@/integrations/supabase/client";

const SLOWEST = 15_000;

/** What went wrong, in the few ways the screens tell apart. */
export type Trouble = "offline" | "wait" | "refused" | "deleted" | "signedOut" | "other";
export class BackupError extends Error {
  constructor(public trouble: Trouble) {
    super(trouble);
  }
}

type Failure = { status?: number | undefined; code?: string | undefined; message?: string };

function troubleOf(error: Failure): Trouble {
  if (typeof navigator !== "undefined" && !navigator.onLine) return "offline";
  if (error.status === 429) return "wait";
  if (/fetch|network|load failed|connection|time(d )?out|abort/i.test(error.message ?? ""))
    return "offline";
  return "other";
}

function check(error: Failure | null): void {
  if (error) throw new BackupError(troubleOf(error));
}

const backups = () => (supabase as unknown as SupabaseClient).from("backups");
const soon = () => AbortSignal.timeout(SLOWEST);

/** Whether the table and the email codes exist yet. They are set up in Lovable, not here. */
export async function isCloudReady(): Promise<boolean> {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const apikey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  if (!url || !apikey) return false;
  try {
    const ask = (path: string) => fetch(url + path, { headers: { apikey }, signal: soon() });
    const [settings, table] = await Promise.all([
      ask("/auth/v1/settings").then((response) => response.json()),
      ask("/rest/v1/backups?select=version&limit=0"),
    ]);
    const { external } = settings as { external?: { email?: boolean } };
    // Without a sign-in the table says no, which still means it is there.
    const isThere = table.ok || ((await table.json()) as { code?: string }).code === "42501"; // Not allowed
    return external?.email === true && isThere;
  } catch {
    return false;
  }
}

/** The email or the code was turned down, rather than something being broken. */
function checkAnswer(error: Failure | null): void {
  const { status = 0 } = error ?? {};
  if (status >= 400 && status < 500 && status !== 429) throw new BackupError("refused");
  check(error);
}

/**
 * Opened from the home screen of an iPhone or a Mac. A link in an email never opens there but in
 * the browser, which can't reach what the app keeps.
 */
export function isApart(): boolean {
  const { standalone, vendor } = navigator as Navigator & { standalone?: boolean };
  const isApp = window.matchMedia("(display-mode: standalone)").matches;
  return standalone === true || (isApp && vendor.startsWith("Apple"));
}

/** The email has a link to tap. It can't show a code too until there is a sender domain. */
export async function sendCode(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${location.origin}/` },
  });
  checkAnswer(error);
}

/** Opened from that link. Read once at the start, because signing in clears it from the address. */
export const cameFromEmail =
  typeof location !== "undefined" && /[#&](access_token|error_code)=/.test(location.hash);
/** The link worked. One that was used before doesn't. */
export const linkWorked = cameFromEmail && location.hash.includes("access_token=");

/** Whose link it was, or nothing when it no longer works. */
export async function emailFromLink(): Promise<string | undefined> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.email?.toLowerCase();
}

/** Without a code it was the link, and that has already signed them in. */
export async function enterCode(email: string, token: string): Promise<void> {
  if (!token) {
    if ((await emailFromLink()) !== email) throw new BackupError("refused");
    return;
  }
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  checkAnswer(error);
}

/** Signs out on this phone only. */
export async function leaveCloud(): Promise<void> {
  await supabase.auth.signOut({ scope: "local" });
}

type Copy = { progress: Progress; version: number };

async function userId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  check(error);
  if (!data.session) throw new BackupError("signedOut");
  return data.session.user.id;
}

export async function readCopy(): Promise<Copy | undefined> {
  const id = await userId();
  const { data, error } = await backups()
    .select("progress, version")
    .eq("user_id", id)
    .abortSignal(soon())
    .maybeSingle<{ progress: unknown; version: number }>();
  check(error);
  if (!data) return undefined;
  // Saved by a newer version of the app: leave it alone.
  if (!isProgress(data.progress)) throw new BackupError("other");
  return { progress: data.progress, version: data.version };
}

/** Saves over the copy numbered `seen`. Gives back its new number, or 0 if another phone was first. */
async function writeCopy(progress: Progress, seen: number): Promise<number> {
  const id = await userId();
  // A new copy starts at the time, so it never has the number of one that was deleted.
  const version = seen === 0 ? Math.floor(Date.now() / 1000) : seen + 1;
  const row = { progress, version };
  if (seen === 0) {
    const { error } = await backups()
      .insert({ ...row, user_id: id })
      .abortSignal(soon());
    if (error?.code === "23505") return 0;
    check(error);
    return version;
  }
  const { data, error } = await backups()
    .update(row)
    .eq("user_id", id)
    .eq("version", seen)
    .select("version")
    .abortSignal(soon());
  check(error);
  return (data ?? []).length > 0 ? version : 0;
}

/** Brings this phone and the copy together. Gives back what both should now hold. */
export async function syncCopy(
  mine: Progress,
  { copy, unsaved }: Pick<Backup, "copy" | "unsaved">,
): Promise<{ progress: Progress; copy: number }> {
  for (let tries = 0; tries < 4; tries += 1) {
    const kept = await readCopy();
    // Deleted from another phone, so this one stops too.
    if (!kept && copy > 0) throw new BackupError("deleted");
    const isNew = kept !== undefined && kept.version !== copy;
    if (kept && !unsaved) {
      return isNew
        ? { progress: kept.progress, copy: kept.version }
        : { progress: mine, copy: kept.version };
    }
    const merge = copy === 0 ? joinProgress : mergeProgress;
    const next = isNew ? merge(mine, kept.progress) : mine;
    const saved = await writeCopy(next, kept?.version ?? 0);
    if (saved) return { progress: next, copy: saved };
  }
  throw new BackupError("other");
}

export async function deleteCopy(): Promise<void> {
  const { error } = await backups()
    .delete()
    .eq("user_id", await userId())
    .abortSignal(soon());
  check(error);
  await leaveCloud();
}
