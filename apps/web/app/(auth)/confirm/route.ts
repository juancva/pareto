import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { completeSignup } from "@/lib/auth/complete-signup";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveDestination, getAppRoleClaim } from "@/lib/auth/resolve-destination";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

const VALID_OTP_TYPES: EmailOtpType[] = [
  "signup",
  "recovery",
  "invite",
  "magiclink",
  "email_change",
  "email",
];

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const type = VALID_OTP_TYPES.includes(rawType as EmailOtpType) ? (rawType as EmailOtpType) : null;
  // S1-S09: branch default destination by type; recovery must land on /update-password
  // so the user can set their new password immediately after token verification.
  const defaultNext = rawType === "recovery" ? "/update-password" : DEFAULT_AUTHENTICATED_ROUTE;
  const next = validateRedirectUrl(searchParams.get("next"), defaultNext);

  if (!token_hash || !type) {
    void logError("auth/confirm", "Missing or invalid OTP params", {
      rawType: rawType?.slice(0, 50) ?? null,
      hasTokenHash: !!token_hash,
    });
    redirect("/error?reason=invalid-params");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash });
  if (!error) {
    // Recovery: verifyOtp put the session in the cookie server-side, so the client
    // sees INITIAL_SESSION-with-session (NOT PASSWORD_RECOVERY). Without an explicit
    // signal the update-password form cannot tell "arrived to reset" from "already
    // signed in" and shows "Link expired". Append recovery=1 (informational only;
    // the session was already verified above) so the form unlocks. next is already
    // validated by validateRedirectUrl; the flag is ours, not user input.
    if (type === "recovery") {
      const sep = next.includes("?") ? "&" : "?";
      redirect(`${next}${sep}recovery=1`);
    }
    // The send-email hook forwards consent=1/welcome=1 from the sign-up form onto
    // this link (supabase/functions/send-email-hook/build-action-url.ts).
    if (type === "signup" || type === "email") {
      await completeSignup({ request, supabase, session: data.session, source: "auth/confirm" });
    }
    // ADR-0129: route non-recovery OTP confirmations by app_role too (was: always
    // redirect(next)). Recovery is exempt above — it must reach /update-password.
    const role = await getAppRoleClaim(supabase);
    redirect(await resolveDestination({ role, returnUrl: next, supabase }));
  }
  void logError("auth/confirm", error.message, { type });
  redirect("/error?reason=otp-failed");
}
