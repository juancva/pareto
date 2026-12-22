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
    if (type === "recovery") {
      const sep = next.includes("?") ? "&" : "?";
      redirect(`${next}${sep}recovery=1`);
    }
    if (type === "signup" || type === "email") {
      await completeSignup({ request, supabase, session: data.session, source: "auth/confirm" });
    }
    const role = await getAppRoleClaim(supabase);
    redirect(await resolveDestination({ role, returnUrl: next, supabase }));
  }
  void logError("auth/confirm", error.message, { type });
  redirect("/error?reason=otp-failed");
}
