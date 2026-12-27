import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { logAudit, logError } from "@/lib/logging";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { getClientIp } from "@/lib/security/client-ip";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const siteOrigin = new URL(env.NEXT_PUBLIC_SITE_URL).origin;

  const matchesOrigin = (value: string | null): boolean => {
    if (!value) return false;
    try {
      return new URL(value).origin === siteOrigin;
    } catch {
      return false;
    }
  };

  if ((origin || referer) && !matchesOrigin(origin) && !matchesOrigin(referer)) {
    void logVisitorError(request.headers, "auth.logout", "origin_mismatch", {
      origin: String(origin).slice(0, 200),
      referer: String(referer).slice(0, 200),
    });
    return NextResponse.json({ ok: false, error: "origin_mismatch" }, { status: 403 });
  }

  try {
    const supabase = await createClient();
    const result = await loadMyProfile(supabase);
    if (!result.ok && result.detail && !["42501", "28000"].includes(result.detail.code ?? "")) {
      void logError("auth.logout", result.detail.message, { code: result.detail.code });
    }

    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      void logError("auth.logout", "signOut returned error", { message: error.message });
    }

    if (result.ok) {
      const ipAddress = getClientIp(request.headers) ?? undefined;
      void logAudit({
        userId: result.profile.id,
        action: AUDIT_ACTIONS.LOGOUT,
        entityType: ENTITY_TYPES.AUTH,
        ipAddress,
      });
    }
  } catch (err) {
    void logError("auth.logout", "signOut threw", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
  return NextResponse.json({ ok: true });
}
