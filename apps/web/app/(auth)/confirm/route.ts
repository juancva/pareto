import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const rawType = searchParams.get("type");
  const VALID_OTP_TYPES: EmailOtpType[] = [
    "signup",
    "recovery",
    "invite",
    "magiclink",
    "email_change",
    "email",
  ];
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
  const { error } = await supabase.auth.verifyOtp({ type, token_hash });
  if (!error) {
    redirect(next);
  }
  void logError("auth/confirm", error.message, { type });
  redirect("/error?reason=otp-failed");
}
