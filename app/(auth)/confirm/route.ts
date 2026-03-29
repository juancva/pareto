import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

function safeRedirectPath(next: string | null): string {
  if (!next) return "/";
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return "/";
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("\\")) return "/";
  return decoded;
}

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
  const next = safeRedirectPath(searchParams.get("next"));

  if (token_hash && type) {
    const supabase = await createClient();

    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });
    if (!error) {
      redirect(next);
    }
    await logError("auth/confirm", error.message, { type });
  } else {
    await logError("auth/confirm", "Missing or invalid OTP params", {
      rawType,
      hasTokenHash: !!token_hash,
    });
  }

  redirect("/error");
}
