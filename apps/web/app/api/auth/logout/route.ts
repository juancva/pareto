import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { logAudit, logError } from "@/lib/logging";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

/**
 * POST /api/auth/logout
 *
 * Same-origin endpoint that calls supabase.auth.signOut() and audits the event.
 *
 * Security gates:
 *  1. Origin/Referer must match NEXT_PUBLIC_SITE_URL when at least one is
 *     present. Modern browsers always send Origin on cross-origin POST per the
 *     Fetch spec, so a malicious site cannot strip both headers from a
 *     forged request. The "both null -> allow" branch is fail-open by design:
 *     logout is idempotent (worst case = unwanted sign-out, no data damage) so
 *     accepting the rare same-origin request that omits both headers is a
 *     reasonable trade-off versus blocking legitimate clients.
 *  2. signOut is a no-op without a session; we still return 200 to keep the
 *     contract idempotent for clients.
 *  3. Audit row written via logAudit (not logAuthEvent: that helper re-resolves
 *     userId from a session cookie that no longer exists post-signOut).
 */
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

  // Reject when at least one header is present but neither matches.
  if ((origin || referer) && !matchesOrigin(origin) && !matchesOrigin(referer)) {
    void logError("auth.logout", "origin_mismatch", {
      origin: origin ?? "null",
      referer: referer ?? "null",
    });
    return NextResponse.json({ ok: false, error: "origin_mismatch" }, { status: 403 });
  }

  let userIdBeforeSignOut: string | null = null;
  try {
    const supabase = await createClient();
    // Resolve user before signOut so the audit row attributes correctly.
    const { data: userData } = await supabase.auth.getUser();
    userIdBeforeSignOut = userData.user?.id ?? null;

    const { error } = await supabase.auth.signOut();
    if (error) {
      void logError("auth.logout", "signOut returned error", { message: error.message });
    }

    if (userIdBeforeSignOut) {
      // logAudit (not logAuthEvent) because the session is gone after signOut
      // and logAuthEvent re-resolves userId from a server-side cookie that no
      // longer exists. We carry the userId we captured pre-signOut.
      // ipAddress is logged for forensics: token-theft typically logs the
      // legitimate user out from a different IP. recordConsent already sets
      // the precedent of capturing IP on auth-adjacent server actions.
      const ipAddress =
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
        request.headers.get("x-real-ip") ??
        undefined;
      void logAudit({
        userId: userIdBeforeSignOut,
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
