"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { createClient } from "@repo/db";
import { useProfile } from "@repo/hooks";
import { toast } from "@/components/ui/sonner";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { validateRedirectUrl } from "@/lib/auth/redirect";
import { reportError } from "@/lib/observability";

function loginAfterEndedSession(): string {
  const { pathname, search } = window.location;
  return authPageHref("/login", validateRedirectUrl(pathname + search), "session-ended");
}

export function DeactivationGuard({ children }: { children?: ReactNode }) {
  const { data: profile, error } = useProfile();
  const code = error && "code" in error ? error.code : null;
  const sessionEnded = code === "auth_required" || code === "not_found" || profile === null;
  const deactivated = profile?.isActive === false;
  const kicked = useRef(false);

  useEffect(() => {
    if (kicked.current) return;
    if (!deactivated && !sessionEnded) return;
    kicked.current = true;

    const supabase = createClient();
    if (deactivated) toast.error("Your account has been deactivated. Signing you out.");

    void supabase.auth
      .signOut({ scope: "local" })
      .then(({ error }) => {
        if (error) reportError(error, { source: "deactivation-guard" });
      })
      .catch((err: unknown) => {
        reportError(err, { source: "deactivation-guard" });
      })
      .finally(() => {
        window.location.replace(
          deactivated ? authPageHref("/login", null, "deactivated") : loginAfterEndedSession(),
        );
      });
  }, [deactivated, sessionEnded]);

  return deactivated || sessionEnded ? null : children;
}
