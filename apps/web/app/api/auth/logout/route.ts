import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { logAudit, logError } from "@/lib/logging";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { getClientIp } from "@/lib/security/client-ip";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

function isFromThisSite(address: string | null): boolean {
  if (!address) return false;
  try {
    return new URL(address).origin === new URL(env.NEXT_PUBLIC_SITE_URL).origin;
  } catch {
    return false;
  }
}

async function endSession(requestHeaders: Headers): Promise<void> {
  const supabase = await createClient();
  const result = await loadMyProfile(supabase);
  if (!result.ok && result.detail && !["42501", "28000"].includes(result.detail.code ?? "")) {
    void logError("auth.logout", result.detail.message, { code: result.detail.code });
  }

  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    void logError("auth.logout", "signOut returned error", { message: error.message });
  } else if (result.ok) {
    void logAudit({
      userId: result.profile.id,
      action: AUDIT_ACTIONS.LOGOUT,
      entityType: ENTITY_TYPES.AUTH,
      ipAddress: getClientIp(requestHeaders) ?? undefined,
    });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");

  if ((origin || referer) && !isFromThisSite(origin) && !isFromThisSite(referer)) {
    void logVisitorError(request.headers, "auth.logout", "origin_mismatch", {
      origin: String(origin).slice(0, 200),
      referer: String(referer).slice(0, 200),
    });
    return NextResponse.json({ ok: false, error: "origin_mismatch" }, { status: 403 });
  }

  try {
    await endSession(request.headers);
  } catch (err) {
    void logError("auth.logout", "signOut threw", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
  return NextResponse.json({ ok: true });
}
