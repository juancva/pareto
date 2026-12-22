import { useCallback, useEffect, useRef } from "react";
import { createClient } from "@repo/db";
import { reportAuthEvent } from "@/lib/auth/report-auth-event";
import { recordConsent } from "@/lib/auth/server-actions";
import { reportFailure } from "@/lib/errors/report-failure";

async function recordSignupConsent(shownVersions: string): Promise<void> {
  const failure = await recordConsent(shownVersions).then(
    ({ error }) => error,
    (thrown: unknown) => thrown,
  );
  if (failure) {
    reportFailure("sign-up.consent", new Error("The consent was not recorded"), { failure });
  }
}

export function useCompleteSignup(shownVersions: string | null) {
  const awaitedUserIdRef = useRef<string | null>(null);
  const isCompletedRef = useRef(false);

  const complete = useCallback(() => {
    awaitedUserIdRef.current = null;
    if (isCompletedRef.current) return;
    isCompletedRef.current = true;
    if (shownVersions) void recordSignupConsent(shownVersions);
    void reportAuthEvent("signup");
  }, [shownVersions]);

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
