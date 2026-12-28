/** Saves one count. The table is only open to the server: see docs/impact.md. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { readCount } from "./count";

const MOST_BYTES = 60_000;

async function saveCount(request: Request): Promise<boolean> {
  // Only from the app itself. Another site can't send this type without asking first.
  if (!/^application\/json/.test(request.headers.get("content-type") ?? "")) return false;
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return false;
  const text = await request.text();
  if (text.length > MOST_BYTES) return false;
  const count = readCount(JSON.parse(text), new Date());
  if (!count) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await (supabaseAdmin as unknown as SupabaseClient).rpc("count_me", {
    p_person: count.person ?? null,
    p_was: count.was ?? null,
    p_verses: count.verses,
    p_heart: count.heart,
    p_days: count.days,
  });
  return !error;
}

/** It never fails out loud. The app tries again the next time it is opened. */
export async function answerCount(request: Request): Promise<Response> {
  const saved = await saveCount(request).catch(() => false);
  return Response.json({ saved }, { headers: { "cache-control": "no-store" } });
}
