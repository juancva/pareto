import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  // S1-S10: use DEFAULT_AUTHENTICATED_ROUTE constant (was hardcoded "/portal/dashboard",
  // inconsistent with /confirm which used "/"). Both now defer to app config.
  const next = validateRedirectUrl(searchParams.get("next"), DEFAULT_AUTHENTICATED_ROUTE);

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
