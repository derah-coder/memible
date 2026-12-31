/** Keeps the times and sends what is due. The tables are only open to the server: docs/reminders.md. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { makeKey, publicKey, wake } from "./push.server";
import { isAddress, readWake } from "./reminder";
import { answer, readOwn } from "./request.server";

const MOST_BYTES = 4000;
/** Hosting only allows so many calls in one go. The rest wait for the next time the timer runs. */
const AT_ONCE = 20;

async function ask<T>(name: string, data: Record<string, unknown>): Promise<T> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: found, error } = await (supabaseAdmin as unknown as SupabaseClient).rpc(name, data);
  if (error) throw error;
  return found as T;
}

/** The first one to ask makes it. When two do, the database keeps one and both get that. */
async function readKey(): Promise<JsonWebKey> {
  const kept = await ask<JsonWebKey | null>("reminder_key", { p_new: null });
  return kept ?? (await ask<JsonWebKey>("reminder_key", { p_new: await makeKey() }));
}

/** What the database says when a function isn't there. */
const MISSING = "PGRST202";

/**
 * The app hides everything about reminders when there is no key. A database that is only busy is
 * something else: the app then keeps the key it has.
 */
export async function answerKey(): Promise<Response> {
  try {
    return answer({ key: publicKey(await readKey()) });
  } catch (error) {
    const isMissing = (error as { code?: string } | null)?.code === MISSING;
    return isMissing ? answer({ key: null }) : new Response(null, { status: 503 });
  }
}

async function saveWake(request: Request): Promise<{ saved: boolean; sent?: boolean }> {
  const now = new Date();
  const asked = readWake(await readOwn(request, MOST_BYTES), now);
  if (!asked) return { saved: false };
  const { address, was, times, hello } = asked;
  await ask("save_reminder", {
    p_address: address,
    p_was: was ?? null,
    p_times: times.map((time) => new Date(time).toISOString()),
  });
  if (!hello) return { saved: true };
  const woken = await wake([address], await readKey(), now);
  return { saved: true, sent: woken.get(address) === "sent" };
}

/** It never fails out loud. The app tries again the next time it is opened. */
export async function answerSave(request: Request): Promise<Response> {
  return answer(await saveWake(request).catch(() => ({ saved: false })));
}

/**
 * Only Lovable's timer gets here (src/routes/api/public/remind.ts). Each reminder is taken out before
 * it is sent, so nobody ever gets one twice.
 */
export async function answerSend(): Promise<Response> {
  const due = await ask<string[] | null>("take_reminders", { p_most: AT_ONCE }).catch(() => []);
  const addresses = (due ?? []).filter(isAddress);
  if (addresses.length === 0) return answer({ sent: 0 });
  const woken = await wake(addresses, await readKey(), new Date());
  const gone = addresses.filter((address) => woken.get(address) === "gone");
  if (gone.length > 0) await ask("forget_reminders", { p_addresses: gone });
  return answer({ sent: addresses.filter((address) => woken.get(address) === "sent").length });
}
