"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { createClient } from "@repo/db";
import { toast } from "@/components/ui/sonner";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { validateRedirectUrl } from "@/lib/auth/redirect";
import { useLostAccess } from "@/lib/hooks/use-lost-access";
import { reportError } from "@/lib/observability";

function loginAfterEndedSession(): string {
  const { pathname, search } = window.location;
  return authPageHref("/login", validateRedirectUrl(pathname + search), "session-ended");
}

export function DeactivationGuard({ children }: { children?: ReactNode }) {
  const lostAccess = useLostAccess();
  const kicked = useRef(false);

  useEffect(() => {
    if (kicked.current || !lostAccess) return;
    kicked.current = true;

    const deactivated = lostAccess === "deactivated";
    const supabase = createClient();
    if (deactivated) toast.error("Your account has been deactivated. Logging you out.");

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
  }, [lostAccess]);

  return lostAccess ? null : children;
}
