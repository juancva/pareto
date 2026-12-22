"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { completeSignup } from "@/lib/auth/complete-signup";
import { requireConfirmLink } from "@/lib/auth/require-confirm-link";
import { getAppRoleClaim, resolveDestination } from "@/lib/auth/resolve-destination";
import { logError } from "@/lib/logging";
import { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function closeOtherSessions(supabase: ServerClient): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (!error) return;
  void logError(
    "auth/confirm",
    `Other sessions stayed open after an email change: ${error.message}`,
    {},
    { alert: true },
  );
}

interface ConfirmedLink {
  destination: string;
}

export async function confirmEmailLinkAction(
  _previous: ConfirmedLink | null,
  formData: FormData,
): Promise<ConfirmedLink> {
  const { link, params } = requireConfirmLink(formData);
  const { tokenHash, type, next } = link;
  const isSignup = type === "signup" || type === "email";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    void logError("auth/confirm", error.message, { type });
    redirect(`/error?reason=${isSignup ? "confirmation-expired" : "otp-failed"}`);
  }

  if (type === "recovery") {
    const sep = next.includes("?") ? "&" : "?";
    return { destination: `${next}${sep}recovery=1` };
  }
  if (type === "email_change" && data.session) await closeOtherSessions(supabase);
  if (isSignup) {
    await completeSignup({
      flags: params,
      requestHeaders: await headers(),
      supabase,
      session: data.session,
      source: "auth/confirm",
    });
  }
  const role = await getAppRoleClaim(supabase);
  return { destination: await resolveDestination({ role, returnUrl: next, supabase }) };
}
