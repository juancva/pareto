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

export interface RecoveryArrival {
  recoveredUserId?: string;
  cameWithCode?: boolean;
}

export interface RecoverySession {
  userId: string | null | undefined;
  failure: AppError | null;
}

function throwIfLinkNotChecked(error: unknown): void {
  const failure = toAppError(error);
  if (LINK_NOT_CHECKED.has(failure.code)) throw failure;
}

export function useRecoverySession({
  recoveredUserId,
  cameWithCode = false,
}: RecoveryArrival): RecoverySession {
  const [userId, setUserId] = useState<string | null>();
  const [failure, setFailure] = useState<AppError | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const sessionUserId = session?.user.id ?? null;
      const isUnlocked =
        event === "PASSWORD_RECOVERY" || cameWithCode || sessionUserId === recoveredUserId;
      setUserId((current) => {
        if (current && current !== sessionUserId) return null;
        return sessionUserId && isUnlocked ? sessionUserId : current;
      });
    });

    supabase.auth
      .getSession()
      .then(({ error }) => {
        if (error) throwIfLinkNotChecked(error);
        setUserId((current) => current ?? null);
      })
      .catch((error: unknown) => setFailure(reportFailure("recovery-session", error)));

    return () => subscription.unsubscribe();
  }, [recoveredUserId, cameWithCode]);

  return { userId, failure };
}
