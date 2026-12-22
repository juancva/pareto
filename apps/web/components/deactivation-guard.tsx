"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@repo/db";
import { useProfile } from "@repo/hooks";
import { toast } from "@/components/ui/sonner";
import { reportError } from "@/lib/observability";

const DEACTIVATION_POLL_MS = 10_000;

export function DeactivationGuard() {
  const { data: profile } = useProfile({ pollIntervalMs: DEACTIVATION_POLL_MS });
  const kicked = useRef(false);

  useEffect(() => {
    if (kicked.current) return;
    if (profile?.isActive !== false) return;
    kicked.current = true;

    const supabase = createClient();
    toast.error("Your account has been deactivated. Signing you out.");

    void supabase.auth
      .signOut()
      .catch((err: unknown) => {
        reportError(err, { source: "deactivation-guard" });
      })
      .finally(() => {
        window.location.replace("/login?reason=deactivated");
      });
  }, [profile?.isActive]);

  return null;
}
