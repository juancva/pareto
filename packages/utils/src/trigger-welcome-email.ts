/**
 * Shared helper to trigger the welcome email Route Handler.
 * Used by both web (sign-up-form.tsx) and mobile (apps/mobile sign-up screen).
 *
 * Cross-platform contract: this helper lives in packages/utils so both surfaces
 * import the same implementation. ADR-0089 (cross-platform parity).
 *
 * In-memory upgrade note: the Route Handler uses in-memory rate limiting
 * (per-instance, resets on cold start). This is defense-in-depth; the DB partial
 * unique index (email_logs_welcome_per_user) is the real idempotency guard.
 * Upgrade to a distributed rate limiter when multi-region prod OR first abuse
 * incident occurs (see apps/web/lib/security/rate-limit.ts comment).
 */

export type TriggerWelcomeEmailResult = {
  ok: boolean;
  skipped?: boolean;
  provider_id?: string;
};

/**
 * Fires the welcome email Route Handler as a best-effort call.
 * Never throws: network errors and non-ok responses are returned as
 * `{ ok: false }` so callers can fire-and-forget without try/catch.
 *
 * @param accessToken - Supabase session access_token from the signed-in session.
 * @param baseUrl - The origin of the web app (e.g. window.location.origin or EXPO_PUBLIC_SITE_URL).
 */
export async function triggerWelcomeEmail(
  accessToken: string,
  baseUrl: string,
): Promise<TriggerWelcomeEmailResult> {
  try {
    const res = await fetch(`${baseUrl}/api/auth/post-signup-email`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    });
    if (!res.ok) {
      return { ok: false };
    }
    const body = (await res.json()) as TriggerWelcomeEmailResult;
    return body;
  } catch {
    // Network error or parse failure — treat as non-fatal.
    return { ok: false };
  }
}
