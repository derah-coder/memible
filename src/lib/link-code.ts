/**
 * An email link often opens in another browser than the one that asked for it: always, for the app
 * on an iPhone's home screen. That browser gets 6 numbers here, to type where it was asked for.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Claims = { email?: unknown; amr?: unknown };

/** Their email, if they proved it is theirs with a code or a link. A password proves nothing. */
export function provenEmail({ email, amr }: Claims): string | undefined {
  if (typeof email !== "string" || !email.trim()) return undefined;
  const methods = Array.isArray(amr) ? (amr as { method?: unknown }[]) : [];
  return methods.some(({ method }) => method === "password") ? undefined : email.toLowerCase();
}

/** Numbers that sign in the email they came with, and no other. Nothing is sent. */
export const readLinkCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<string | undefined> => {
    const email = provenEmail(context.claims);
    if (!email) return undefined;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    return error ? undefined : data.properties.email_otp;
  });
