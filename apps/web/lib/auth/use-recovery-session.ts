"use client";

import { useEffect, useState } from "react";
import { createClient } from "@repo/db";
import { toAppError, type AppError, type AppErrorCode } from "@repo/db/errors";
import { reportFailure } from "@/lib/errors/report-failure";

const LINK_NOT_CHECKED: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "network",
  "unavailable",
  "rate_limited",
]);

export interface RecoverySession {
  hasSession: boolean | null;
  failure: AppError | null;
}

function throwIfLinkNotChecked(error: unknown): void {
  const failure = toAppError(error);
  if (LINK_NOT_CHECKED.has(failure.code)) throw failure;
}

export function useRecoverySession(cameViaRecovery: boolean): RecoverySession {
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<AppError | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (cameViaRecovery && session)) {
        setHasSession(true);
      } else if (event === "SIGNED_OUT") {
        setHasSession(false);
      }
    });

    supabase.auth
      .getSession()
      .then(({ error }) => {
        if (error) throwIfLinkNotChecked(error);
        setHasSession((current) => current ?? false);
      })
      .catch((error: unknown) => setFailure(reportFailure("recovery-session", error)));

    return () => subscription.unsubscribe();
  }, [cameViaRecovery]);

  return { hasSession, failure };
}
