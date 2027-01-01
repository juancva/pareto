import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { logAudit, logError } from "@/lib/logging";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { logFailure } from "@/lib/errors/log-failure";
import { loadMyProfile } from "@/lib/auth/load-my-profile";

function originOf(address: string | null): string | null {
  if (!address) return null;
  return URL.canParse(address) ? new URL(address).origin : "unreadable";
}

async function endSession(): Promise<void> {
  const supabase = await createClient();
  const result = await loadMyProfile(supabase);
  if (!result.ok && !["42501", "28000"].includes(result.error.code ?? "")) {
    logFailure("auth.logout", result.error);
  }

  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    void logError("auth.logout", "signOut returned error", { message: error.message });
  } else if (result.ok) {
    void logAudit({
      actorId: result.profile.id,
      action: "user.logged_out",
      entityType: "user",
      entityId: result.profile.id,
    });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const origin = originOf(request.headers.get("origin"));
  const referer = originOf(request.headers.get("referer"));
  const thisSite = originOf(env.NEXT_PUBLIC_SITE_URL);

  if ((origin || referer) && origin !== thisSite && referer !== thisSite) {
    const context = { origin, referer };
    void logVisitorError(request.headers, "auth.logout", "origin_mismatch", context, {
      alert: false,
    });
    return NextResponse.json({ ok: false, error: "origin_mismatch" }, { status: 403 });
  }

  try {
    await endSession();
  } catch (err) {
    void logError("auth.logout", "signOut threw", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
  return NextResponse.json({ ok: true });
}
