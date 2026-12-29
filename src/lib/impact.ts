/** The owner's page. Its numbers are added up in the database: see docs/impact.md. */
import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dayKey, shiftDays } from "./days";

export type Impact = {
  /** The day counting began. Empty before the first one. */
  since: string | null;
  opened: number;
  practised: number;
  /** Practised on more than one day. */
  returned: number;
  verses: number;
  heart: number;
  words: number;
  /** The last eight weeks, oldest first. */
  weeks: { monday: string; people: number }[];
  signedUp: number;
  /** The newest hundred. */
  signed: { email: string; joined: string; last: string | null; confirmed: boolean }[];
};
/** "notYours" for everyone else, "notReady" until the database part is set up. */
export type ImpactAnswer = Impact | "notYours" | "notReady";

type Claims = { email?: unknown; amr?: unknown };

/** Whether they are the owner. The email has to be proven by a code or a link, not a password. */
export function isOwner({ email, amr }: Claims, owner: string | undefined): boolean {
  const wanted = owner?.trim().toLowerCase();
  if (!wanted || typeof email !== "string" || email.toLowerCase() !== wanted) return false;
  const methods = Array.isArray(amr) ? (amr as { method?: unknown }[]) : [];
  return !methods.some(({ method }) => method === "password");
}

export const readImpact = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((today: unknown): string => {
    if (typeof today !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("Bad day");
    return today;
  })
  .handler(async ({ context, data: today }): Promise<ImpactAnswer> => {
    if (!isOwner(context.claims, process.env["OWNER_EMAIL"])) return "notYours";
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data, error } = await (supabaseAdmin as unknown as SupabaseClient).rpc("impact", {
        p_owner: context.userId,
        p_today: today,
      });
      return error || !data ? "notReady" : (data as Impact);
    } catch {
      return "notReady";
    }
  });

/** Made up, to look at the page with ?demo=1&view=impact. */
export function exampleImpact(today: Date): Impact {
  const day = (back: number) => dayKey(shiftDays(today, -back));
  const monday = (today.getDay() + 6) % 7;
  const people = [3, 5, 4, 9, 12, 11, 17, 21];
  return {
    since: day(monday + 49),
    opened: 52,
    practised: 38,
    returned: 24,
    verses: 214,
    heart: 61,
    words: 12340,
    weeks: people.map((count, i) => ({ monday: day(monday + 7 * (7 - i)), people: count })),
    signedUp: 2,
    signed: [
      { email: "anna@example.com", joined: day(2), last: day(0), confirmed: true },
      { email: "ben@example.com", joined: day(9), last: day(1), confirmed: true },
      {
        email: "a.very.long.address.of.someone@example.com",
        joined: day(20),
        last: null,
        confirmed: false,
      },
    ],
  };
}
