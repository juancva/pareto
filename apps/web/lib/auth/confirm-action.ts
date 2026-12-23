"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { completeSignup } from "@/lib/auth/complete-signup";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { toAppError } from "@repo/db/errors";
import {
  isSignupLink,
  LINK_NOT_CHECKED,
  opensNewAccount,
  type ConfirmLink,
} from "@/lib/auth/confirm-link";
import { requireConfirmLink } from "@/lib/auth/require-confirm-link";
import { getAppRoleClaim, resolveDestination } from "@/lib/auth/resolve-destination";
import { logError } from "@/lib/logging";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { getClientIp } from "@/lib/security/client-ip";
import { checkRateLimit, returnAttempt } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

const FAILED_LINK_LIMIT = { maxRequests: 5, windowSeconds: 300 };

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

function expiredConfirmationHref(next: string): string {
  const page = "/error?reason=confirmation-expired";
  return next === DEFAULT_AUTHENTICATED_ROUTE
    ? page
    : `${page}&return-url=${encodeURIComponent(next)}`;
}

function failedLinkHref(error: unknown, { type, next }: ConfirmLink): string {
  const { code } = toAppError(error);
  if (code === "rate_limited") return "/error?reason=rate-limited";
  if (LINK_NOT_CHECKED.has(code)) return "/error?reason=unavailable";
  return isSignupLink(type) ? expiredConfirmationHref(next) : "/error?reason=otp-failed";
}

type ConfirmedLink = { destination: string } | { otherAddressPending: true };

export async function confirmEmailLinkAction(
  _previous: ConfirmedLink | null,
  formData: FormData,
): Promise<ConfirmedLink> {
  const { link, params } = requireConfirmLink(formData);
  const { tokenHash, type, next } = link;
  const requestHeaders = await headers();
  const address = getClientIp(requestHeaders);
  const failedLinksKey = `failed-link:${address}`;
  if (address && !checkRateLimit(failedLinksKey, FAILED_LINK_LIMIT).allowed) {
    redirect("/error?reason=rate-limited");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error?.code !== "otp_expired") returnAttempt(failedLinksKey);
  if (error) {
    void logVisitorError(requestHeaders, "auth/confirm", error.message, { type });
    redirect(failedLinkHref(error, link));
  }

  if (type === "recovery") {
    const sep = next.includes("?") ? "&" : "?";
    return { destination: `${next}${sep}recovery=1` };
  }
  if (type === "email_change") {
    if (!data.session) return { otherAddressPending: true };
    await closeOtherSessions(supabase);
  }
  if (opensNewAccount(type)) {
    await completeSignup({
      flags: params,
      requestHeaders,
      supabase,
      session: data.session,
      source: "auth/confirm",
    });
  }
  const role = await getAppRoleClaim(supabase);
  return { destination: await resolveDestination({ role, returnUrl: next, supabase }) };
}
