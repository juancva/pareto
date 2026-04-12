import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { validateRedirectUrl } from "@/lib/auth/redirect";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const next = validateRedirectUrl(searchParams.get("next"), "/portal/dashboard");

  if (!code) {
    void logError("auth/callback", "Missing OAuth code", {});
    redirect("/error?reason=invalid-params");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (!error) {
    redirect(next);
  }

  void logError("auth/callback", error.message, { errorCode: error.code ?? "unknown" });
  redirect("/error?reason=oauth-failed");
}
