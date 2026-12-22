import { useCallback, useEffect, useRef } from "react";
import { createClient } from "@repo/db";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { reportAuthEvent } from "@/lib/auth/report-auth-event";
import { recordConsent } from "@/lib/auth/server-actions";
import { reportFailure } from "@/lib/errors/report-failure";

async function recordSignupConsent(): Promise<void> {
  const results = await Promise.allSettled([
    recordConsent("terms_of_service", CONSENT_CONFIG.termsVersion),
    recordConsent("privacy_policy", CONSENT_CONFIG.privacyVersion),
  ]);
  const failed = results.filter((r) => r.status === "rejected" || r.value.error !== null);
  if (failed.length > 0) {
    reportFailure("sign-up.consent", new Error("The consent was not recorded"), { failed });
  }
}

export function useCompleteSignup() {
  const awaitedUserIdRef = useRef<string | null>(null);
  const isCompletedRef = useRef(false);

  const complete = useCallback(() => {
    awaitedUserIdRef.current = null;
    if (isCompletedRef.current) return;
    isCompletedRef.current = true;
    if (CONSENT_CONFIG.enabled) void recordSignupConsent();
    void reportAuthEvent("signup");
  }, []);

  const completeOnSignInOf = useCallback((userId: string | null) => {
    awaitedUserIdRef.current = userId;
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user.id === awaitedUserIdRef.current) complete();
      if (event === "TOKEN_REFRESHED" && session) {
        supabase.realtime.setAuth(session.access_token);
      }
    });
    return () => subscription.unsubscribe();
  }, [complete]);

  return { complete, completeOnSignInOf };
}
